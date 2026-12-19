import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { timingSafeEqual } from 'node:crypto'
import {
  OAUTH_PENDING_LINK_COOKIE,
  OAUTH_TX_COOKIE,
  OAuthPendingLinkPayload,
  OAuthProviderName,
  OAuthTxPayload,
  buildFacebookAuthorizeUrl,
  buildGoogleAuthorizeUrl,
  exchangeAndVerifyFacebookCode,
  exchangeAndVerifyGoogleCode,
  generatePkceAndState,
  getFacebookConfig,
  getGoogleConfig,
  sanitizeNextUrl,
  signOAuthPayload,
  verifyOAuthPayload,
} from './oauth'
import {
  createUserAccount,
  findUserByEmail,
  findUserByProvider,
  findUserByUsername,
  linkProviderToUser,
} from './db'
import { getAuthenticatedUserFromCookies, issueSessionForUser } from './auth-service'
import { getAuthCookieOptions } from './tokens'
import { extractRequestMeta, logSecurityEvent } from './audit'
import { recordLoginAttempt } from './rate-limit'

function redirectWithError(request: Request, nextPath: string, message: string) {
  const loginUrl = new URL('/login', request.url)
  if (nextPath && nextPath !== '/home') loginUrl.searchParams.set('next', nextPath)
  loginUrl.searchParams.set('error', message)
  return NextResponse.redirect(loginUrl)
}

async function generateUniqueUsername(baseName: string | null, email: string | null): Promise<string> {
  const seed = (baseName || (email ? email.split('@')[0] : 'member'))
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 22) || 'member'

  const candidate = seed.length >= 3 ? seed : `user_${seed}`
  if (!(await findUserByUsername(candidate))) return candidate

  for (let i = 0; i < 6; i++) {
    const withSuffix = `${candidate.slice(0, 20)}_${Math.random().toString(36).slice(2, 6)}`
    if (!(await findUserByUsername(withSuffix))) return withSuffix
  }
  return `usr_${Date.now().toString(36)}`
}

export async function handleOAuthStart(
  request: Request,
  provider: OAuthProviderName
): Promise<NextResponse> {
  const { searchParams } = new URL(request.url)
  const mode = searchParams.get('mode') === 'link' ? 'link' : 'login'
  const next = sanitizeNextUrl(searchParams.get('next') || (mode === 'link' ? '/profile/settings?tab=account' : '/home'))

  let linkUserId: string | undefined
  if (mode === 'link') {
    const user = await getAuthenticatedUserFromCookies()
    if (!user) {
      return redirectWithError(request, next, 'Please log in first before linking an account.')
    }
    linkUserId = user.id
  }

  const config = provider === 'google' ? getGoogleConfig(request) : getFacebookConfig(request)
  if (!config.configured) {
    const label = provider === 'google' ? 'Google' : 'Facebook'
    return redirectWithError(
      request,
      next,
      `${label} OAuth is not configured yet. Add ${provider.toUpperCase()}_CLIENT_ID & ${provider.toUpperCase()}_CLIENT_SECRET in .env.local.`
    )
  }

  const { state, codeVerifier, codeChallenge } = generatePkceAndState()
  const tx: OAuthTxPayload = {
    provider,
    state,
    codeVerifier,
    mode,
    ...(linkUserId ? { linkUserId } : {}),
    next,
    exp: Date.now() + 10 * 60 * 1000,
  }

  const authorizeUrl =
    provider === 'google'
      ? buildGoogleAuthorizeUrl({
          clientId: config.clientId,
          redirectUri: config.redirectUri,
          state,
          codeChallenge,
        })
      : buildFacebookAuthorizeUrl({
          clientId: config.clientId,
          redirectUri: config.redirectUri,
          state,
          codeChallenge,
        })

  const response = NextResponse.redirect(authorizeUrl)
  response.cookies.set(OAUTH_TX_COOKIE, signOAuthPayload(tx), getAuthCookieOptions(600))
  return response
}

export async function handleOAuthCallback(
  request: Request,
  provider: OAuthProviderName
): Promise<NextResponse> {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code') || ''
  const state = searchParams.get('state') || ''
  const oauthErr = searchParams.get('error')

  const cookieStore = await cookies()
  const rawTx = cookieStore.get(OAUTH_TX_COOKIE)?.value
  const tx = verifyOAuthPayload<OAuthTxPayload>(rawTx)

  const clearTx = (res: NextResponse) => {
    res.cookies.set(OAUTH_TX_COOKIE, '', getAuthCookieOptions(0))
    return res
  }

  if (oauthErr) {
    return clearTx(redirectWithError(request, tx?.next || '/home', 'Social sign-in was cancelled.'))
  }

  if (!tx || tx.provider !== provider || !code || !state) {
    return clearTx(redirectWithError(request, '/home', 'Invalid or expired OAuth verification state.'))
  }

  const stateA = Buffer.from(state, 'utf8')
  const stateB = Buffer.from(tx.state, 'utf8')
  if (stateA.length !== stateB.length || !timingSafeEqual(stateA, stateB)) {
    return clearTx(redirectWithError(request, tx.next, 'OAuth CSRF state check failed.'))
  }

  const config = provider === 'google' ? getGoogleConfig(request) : getFacebookConfig(request)
  if (!config.configured) {
    return clearTx(redirectWithError(request, tx.next, `${provider} OAuth credentials missing.`))
  }

  const meta = extractRequestMeta(request)

  try {
    const profile =
      provider === 'google'
        ? await exchangeAndVerifyGoogleCode({
            code,
            codeVerifier: tx.codeVerifier,
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            redirectUri: config.redirectUri,
          })
        : await exchangeAndVerifyFacebookCode({
            code,
            codeVerifier: tx.codeVerifier,
            clientId: config.clientId,
            clientSecret: config.clientSecret,
            redirectUri: config.redirectUri,
          })

    // 1. Account Linking Mode (user was already authenticated)
    if (tx.mode === 'link' && tx.linkUserId) {
      const currentUser = await getAuthenticatedUserFromCookies()
      if (!currentUser || currentUser.id !== tx.linkUserId) {
        return clearTx(redirectWithError(request, '/login', 'Session expired during linking.'))
      }
      const linked = await linkProviderToUser({
        userId: currentUser.id,
        provider,
        providerUserId: profile.providerUserId,
        email: profile.email,
      })
      if (!linked.ok) {
        return clearTx(redirectWithError(request, tx.next, linked.error || 'Could not link provider.'))
      }

      await logSecurityEvent({
        actorUserId: currentUser.id,
        targetUserId: currentUser.id,
        action: 'provider_linked',
        details: { provider },
        ipAddress: meta.ipAddress,
      })

      const targetUrl = new URL(tx.next, request.url)
      targetUrl.searchParams.set('linked', provider)
      return clearTx(NextResponse.redirect(targetUrl))
    }

    // 2. Existing Provider Login
    const existingByProvider = await findUserByProvider(provider, profile.providerUserId)
    if (existingByProvider) {
      if (existingByProvider.status !== 'active' || existingByProvider.deletedAt) {
        return clearTx(redirectWithError(request, tx.next, 'This account is suspended or inactive.'))
      }

      await recordLoginAttempt({
        userId: existingByProvider.id,
        identifier: profile.email || profile.providerUserId,
        method: provider,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        success: true,
      })
      await logSecurityEvent({
        actorUserId: existingByProvider.id,
        targetUserId: existingByProvider.id,
        action: 'login_succeeded',
        details: { method: provider },
        ipAddress: meta.ipAddress,
      })

      const dest = existingByProvider.mustChangePassword
        ? `/force-change-password?next=${encodeURIComponent(tx.next)}`
        : tx.next
      const res = clearTx(NextResponse.redirect(new URL(dest, request.url)))
      await issueSessionForUser(res, existingByProvider, meta)
      return res
    }

    // 3. Matching Email Found -> Ownership Verification Required Before Linking (no duplicate accounts!)
    if (profile.email) {
      const existingByEmail = await findUserByEmail(profile.email)
      if (existingByEmail) {
        const pendingLink: OAuthPendingLinkPayload = {
          provider,
          providerUserId: profile.providerUserId,
          email: profile.email,
          existingUserId: existingByEmail.id,
          next: tx.next,
          exp: Date.now() + 10 * 60 * 1000,
        }

        await logSecurityEvent({
          actorUserId: existingByEmail.id,
          targetUserId: existingByEmail.id,
          action: 'oauth_link_verification_required',
          details: { provider },
          ipAddress: meta.ipAddress,
        })

        const linkUrl = new URL('/login', request.url)
        linkUrl.searchParams.set('linkPending', '1')
        linkUrl.searchParams.set('provider', provider)
        linkUrl.searchParams.set('email', profile.email)
        linkUrl.searchParams.set('next', tx.next)

        const res = clearTx(NextResponse.redirect(linkUrl))
        res.cookies.set(
          OAUTH_PENDING_LINK_COOKIE,
          signOAuthPayload(pendingLink),
          getAuthCookieOptions(600)
        )
        return res
      }
    }

    // 4. Brand-New User Registration via OAuth (role strictly defaults to 'user')
    const username = await generateUniqueUsername(profile.name, profile.email)
    const newUser = await createUserAccount({
      email: profile.email,
      emailVerifiedAt: profile.email && profile.emailVerified ? new Date() : null,
      role: 'user',
      username,
      displayName: profile.name || username,
      provider: {
        provider,
        providerUserId: profile.providerUserId,
        email: profile.email,
      },
      startingTitleSlug: 'member',
    })

    await logSecurityEvent({
      actorUserId: newUser.id,
      targetUserId: newUser.id,
      action: 'user_signed_up',
      details: { method: provider, role: 'user' },
      ipAddress: meta.ipAddress,
    })

    const res = clearTx(NextResponse.redirect(new URL(tx.next, request.url)))
    await issueSessionForUser(res, newUser, meta)
    return res
  } catch (err: any) {
    return clearTx(
      redirectWithError(
        request,
        tx.next,
        err?.message || 'Social authentication failed. Please try again.'
      )
    )
  }
}
