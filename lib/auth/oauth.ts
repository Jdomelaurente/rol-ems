import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { getSiteBaseUrl } from './mailer'

export const OAUTH_TX_COOKIE = 'oauth_tx'
export const OAUTH_PENDING_LINK_COOKIE = 'oauth_pending_link'

export type OAuthProviderName = 'google' | 'facebook'

export type OAuthTxPayload = {
  provider: OAuthProviderName
  state: string
  codeVerifier: string
  mode: 'login' | 'link'
  linkUserId?: string
  next: string
  exp: number
}

export type OAuthPendingLinkPayload = {
  provider: OAuthProviderName
  providerUserId: string
  email: string
  existingUserId: string
  next: string
  exp: number
}

function oauthSigningKey(): string {
  return process.env.JWT_ACCESS_SECRET || process.env.SESSION_SECRET || 'rol-ems-insecure-dev-secret'
}

export function signOAuthPayload(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = createHmac('sha256', oauthSigningKey()).update(body).digest('base64url')
  return `${body}.${sig}`
}

export function verifyOAuthPayload<T extends { exp?: number }>(token: string | undefined): T | null {
  if (!token || typeof token !== 'string') return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const expected = createHmac('sha256', oauthSigningKey()).update(body).digest('base64url')
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as T
    if (decoded.exp && Date.now() > decoded.exp) return null
    return decoded
  } catch {
    return null
  }
}

export function sanitizeNextUrl(rawNext: string | null | undefined): string {
  if (rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//')) {
    return rawNext
  }
  return '/home'
}

export function generatePkceAndState(): {
  state: string
  codeVerifier: string
  codeChallenge: string
} {
  const state = randomBytes(32).toString('base64url')
  const codeVerifier = randomBytes(48).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  return { state, codeVerifier, codeChallenge }
}

export function getGoogleConfig(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID || ''
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET || ''
  const configured =
    Boolean(clientId && clientSecret) &&
    !clientId.includes('your_google') &&
    !clientSecret.includes('your_google')
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI || `${getSiteBaseUrl(request)}/api/auth/oauth/google/callback`
  return { clientId, clientSecret, redirectUri, configured }
}

export function getFacebookConfig(request: Request) {
  const clientId = process.env.FACEBOOK_CLIENT_ID || ''
  const clientSecret = process.env.FACEBOOK_CLIENT_SECRET || ''
  const configured =
    Boolean(clientId && clientSecret) &&
    !clientId.includes('your_facebook') &&
    !clientSecret.includes('your_facebook')
  const redirectUri =
    process.env.FACEBOOK_REDIRECT_URI || `${getSiteBaseUrl(request)}/api/auth/oauth/facebook/callback`
  return { clientId, clientSecret, redirectUri, configured }
}

export function buildGoogleAuthorizeUrl(params: {
  clientId: string
  redirectUri: string
  state: string
  codeChallenge: string
}): string {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'openid email profile')
  url.searchParams.set('state', params.state)
  url.searchParams.set('code_challenge', params.codeChallenge)
  url.searchParams.set('code_challenge_method', 'S256')
  url.searchParams.set('prompt', 'select_account')
  return url.toString()
}

export async function exchangeAndVerifyGoogleCode(params: {
  code: string
  codeVerifier: string
  clientId: string
  clientSecret: string
  redirectUri: string
}): Promise<{
  providerUserId: string
  email: string | null
  emailVerified: boolean
  name: string | null
  avatarUrl: string | null
}> {
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
      code_verifier: params.codeVerifier,
    }).toString(),
  })

  if (!tokenRes.ok) {
    throw new Error('Failed to exchange Google authorization code.')
  }

  const tokenData = (await tokenRes.json()) as { id_token?: string; access_token?: string }
  if (!tokenData.id_token || !tokenData.access_token) {
    throw new Error('Google token response was incomplete.')
  }

  // Server-side verification of ID token audience & claims via Google tokeninfo + userinfo
  const verifyRes = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(tokenData.id_token)}`
  )
  if (!verifyRes.ok) {
    throw new Error('Failed to verify Google ID token server-side.')
  }
  const claims = (await verifyRes.json()) as {
    aud?: string
    sub?: string
    email?: string
    email_verified?: string | boolean
    name?: string
    picture?: string
  }

  if (claims.aud !== params.clientId || !claims.sub) {
    throw new Error('Google ID token audience or subject mismatch.')
  }

  return {
    providerUserId: claims.sub,
    email: claims.email ? claims.email.toLowerCase().trim() : null,
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    name: claims.name || null,
    avatarUrl: claims.picture || null,
  }
}

export function buildFacebookAuthorizeUrl(params: {
  clientId: string
  redirectUri: string
  state: string
  codeChallenge: string
}): string {
  const url = new URL('https://www.facebook.com/v20.0/dialog/oauth')
  url.searchParams.set('client_id', params.clientId)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('scope', 'email,public_profile')
  url.searchParams.set('state', params.state)
  url.searchParams.set('code_challenge', params.codeChallenge)
  url.searchParams.set('code_challenge_method', 'S256')
  return url.toString()
}

export async function exchangeAndVerifyFacebookCode(params: {
  code: string
  codeVerifier: string
  clientId: string
  clientSecret: string
  redirectUri: string
}): Promise<{
  providerUserId: string
  email: string | null
  emailVerified: boolean
  name: string | null
  avatarUrl: string | null
}> {
  const tokenUrl = new URL('https://graph.facebook.com/v20.0/oauth/access_token')
  tokenUrl.searchParams.set('client_id', params.clientId)
  tokenUrl.searchParams.set('redirect_uri', params.redirectUri)
  tokenUrl.searchParams.set('client_secret', params.clientSecret)
  tokenUrl.searchParams.set('code', params.code)
  tokenUrl.searchParams.set('code_verifier', params.codeVerifier)

  const tokenRes = await fetch(tokenUrl.toString())
  if (!tokenRes.ok) {
    throw new Error('Failed to exchange Facebook authorization code.')
  }
  const tokenData = (await tokenRes.json()) as { access_token?: string }
  if (!tokenData.access_token) {
    throw new Error('Facebook access token missing.')
  }

  // Server-side proof + token verification
  const appAccessToken = `${params.clientId}|${params.clientSecret}`
  const debugRes = await fetch(
    `https://graph.facebook.com/debug_token?input_token=${encodeURIComponent(
      tokenData.access_token
    )}&access_token=${encodeURIComponent(appAccessToken)}`
  )
  const debugData = await debugRes.json().catch(() => null)
  if (!debugRes.ok || !debugData?.data?.is_valid || String(debugData?.data?.app_id) !== params.clientId) {
    throw new Error('Facebook token validation failed.')
  }

  const appSecretProof = createHmac('sha256', params.clientSecret)
    .update(tokenData.access_token)
    .digest('hex')

  const profileRes = await fetch(
    `https://graph.facebook.com/v20.0/me?fields=id,name,email,picture.type(large)&access_token=${encodeURIComponent(
      tokenData.access_token
    )}&appsecret_proof=${appSecretProof}`
  )
  if (!profileRes.ok) {
    throw new Error('Failed to fetch Facebook profile.')
  }
  const profile = (await profileRes.json()) as {
    id?: string
    name?: string
    email?: string
    picture?: { data?: { url?: string } }
  }
  if (!profile.id) {
    throw new Error('Facebook profile ID missing.')
  }

  return {
    providerUserId: String(profile.id),
    email: profile.email ? profile.email.toLowerCase().trim() : null,
    emailVerified: Boolean(profile.email),
    name: profile.name || null,
    avatarUrl: profile.picture?.data?.url || null,
  }
}
