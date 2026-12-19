import { prisma, isDatabaseConfigured } from '@/lib/prisma'
import { getLocalStateDocument, setLocalStateDocument } from '@/lib/local-store'

export type AppRole = 'admin' | 'creator' | 'user'
export type AccountStatus = 'active' | 'suspended' | 'deleted'

export type AuthUserRecord = {
  id: string
  email: string | null
  emailVerifiedAt: string | null
  phone: string | null
  phoneVerifiedAt: string | null
  passwordHash: string | null
  role: AppRole
  status: AccountStatus
  mustChangePassword: boolean
  tokenVersion: number
  twoFactorEnabled: boolean
  twoFactorMethod: string | null
  twoFactorSecret: string | null
  deletedAt: string | null
  purgeAfter: string | null
  createdAt: string
  updatedAt: string
  profile: UserProfileRecord | null
  providers: AuthProviderRecord[]
  titles: { id: string; slug: string; name: string; color: string; icon: string | null; rarity: string; builtIn: boolean }[]
}

export type TitleRecord = {
  id: string
  slug: string
  name: string
  color: string
  icon: string | null
  rarity: string
  builtIn: boolean
  createdAt?: string
}

export type UserProfileRecord = {
  userId: string
  username: string
  displayName: string
  avatarUrl: string | null
  coverBannerUrl: string | null
  bio: string | null
  activeTitleId: string | null
  activeTitle?: TitleRecord | null
  settings: Record<string, any>
  createdAt?: string
  updatedAt?: string
}

export type AuthProviderRecord = {
  id: string
  userId: string
  provider: string
  providerUserId: string
  email: string | null
  createdAt: string
}

export type RefreshTokenRecord = {
  id: string
  userId: string
  tokenHash: string
  familyId: string
  tokenVersion: number
  deviceInfo: string | null
  ipAddress: string | null
  lastActiveAt: string
  expiresAt: string
  revokedAt: string | null
  replacedByHash: string | null
  createdAt: string
}

export type PasswordResetTokenRecord = {
  id: string
  userId: string
  tokenHash: string
  purpose: 'password_reset' | 'email_verify'
  targetEmail: string | null
  expiresAt: string
  usedAt: string | null
  createdAt: string
}

export type LoginAttemptRecord = {
  id: string
  userId: string | null
  identifier: string
  method: string
  ipAddress: string | null
  userAgent: string | null
  success: boolean
  failureReason: string | null
  createdAt: string
}

export type AuditLogRecord = {
  id: string
  actorUserId: string | null
  targetUserId: string | null
  action: string
  details: any
  ipAddress: string | null
  createdAt: string
}

export const BUILT_IN_TITLES: Omit<TitleRecord, 'createdAt'>[] = [
  { id: 'title-founder', slug: 'founder', name: 'Founder', color: '#E1A728', icon: '👑', rarity: 'Legendary', builtIn: true },
  { id: 'title-guardian', slug: 'guardian', name: 'Guardian', color: '#1E5336', icon: '🛡️', rarity: 'Epic', builtIn: true },
  { id: 'title-creator', slug: 'creator', name: 'Creator', color: '#0F766E', icon: '✨', rarity: 'Rare', builtIn: true },
  { id: 'title-verified-creator', slug: 'verified-creator', name: 'Verified Creator', color: '#0284C7', icon: '✅', rarity: 'Epic', builtIn: true },
  { id: 'title-member', slug: 'member', name: 'Member', color: '#6B756B', icon: '🌿', rarity: 'Common', builtIn: true },
]

const AUTH_FALLBACK_KEY = '__auth_system_store__'

type FallbackAuthStore = {
  users: any[]
  profiles: any[]
  providers: any[]
  titles: any[]
  userTitles: any[]
  refreshTokens: any[]
  resetTokens: any[]
  otpCodes: any[]
  loginAttempts: any[]
  auditLogs: any[]
  creatorApplications: any[]
  systemSettings: Record<string, any>
}

function getFallbackStore(): FallbackAuthStore {
  const doc = getLocalStateDocument(AUTH_FALLBACK_KEY) as FallbackAuthStore | null
  if (doc && Array.isArray(doc.users)) {
    if (!Array.isArray(doc.titles) || doc.titles.length === 0) {
      doc.titles = [...BUILT_IN_TITLES]
    }
    return doc
  }
  const initial: FallbackAuthStore = {
    users: [],
    profiles: [],
    providers: [],
    titles: [...BUILT_IN_TITLES],
    userTitles: [],
    refreshTokens: [],
    resetTokens: [],
    otpCodes: [],
    loginAttempts: [],
    auditLogs: [],
    creatorApplications: [],
    systemSettings: { allow_creator_applications: true },
  }
  setLocalStateDocument(AUTH_FALLBACK_KEY, initial)
  return initial
}

function saveFallbackStore(store: FallbackAuthStore): void {
  setLocalStateDocument(AUTH_FALLBACK_KEY, store)
}

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

let relationalUsersCache: { available: boolean; expiresAt: number } | null = null
let relationalProbeInFlight: Promise<boolean> | null = null

export async function canUseRelationalUsers(): Promise<boolean> {
  if (!isDatabaseConfigured()) return false
  const now = Date.now()
  if (relationalUsersCache && now < relationalUsersCache.expiresAt) {
    return relationalUsersCache.available
  }
  if (relationalProbeInFlight) {
    return relationalProbeInFlight
  }

  relationalProbeInFlight = (async () => {
    try {
      await (prisma as any).user.findMany({ take: 1 })
      relationalUsersCache = { available: true, expiresAt: Date.now() + 60_000 }
      return true
    } catch {
      relationalUsersCache = { available: false, expiresAt: Date.now() + 30_000 }
      return false
    } finally {
      relationalProbeInFlight = null
    }
  })()

  return relationalProbeInFlight
}

let titlesCache: { rows: TitleRecord[]; expiresAt: number; relationalVerified: boolean } | null = null

export function invalidateTitlesCache(): void {
  titlesCache = null
}

export async function ensureBuiltInTitles(): Promise<TitleRecord[]> {
  const now = Date.now()
  const useDb = await canUseRelationalUsers()
  if (titlesCache && now < titlesCache.expiresAt && titlesCache.relationalVerified === useDb) {
    return titlesCache.rows
  }

  if (useDb) {
    try {
      for (const t of BUILT_IN_TITLES) {
        await prisma.title.upsert({
          where: { slug: t.slug },
          update: {},
          create: {
            id: t.id,
            slug: t.slug,
            name: t.name,
            color: t.color,
            icon: t.icon,
            rarity: t.rarity,
            builtIn: true,
          },
        })
      }
      const rows = await prisma.title.findMany({ orderBy: { createdAt: 'asc' } })
      const formatted = rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }))
      titlesCache = { rows: formatted, expiresAt: Date.now() + 60_000, relationalVerified: true }
      return formatted
    } catch (err) {
      console.warn('ensureBuiltInTitles relational fallback notice:', err)
    }
  }

  const store = getFallbackStore()
  let changed = false
  for (const t of BUILT_IN_TITLES) {
    if (!store.titles.some((x) => x.slug === t.slug)) {
      store.titles.push({ ...t, createdAt: new Date().toISOString() })
      changed = true
    }
  }
  if (changed) {
    saveFallbackStore(store)
  }
  titlesCache = { rows: store.titles, expiresAt: Date.now() + 15_000, relationalVerified: false }
  return store.titles
}

function hydrateFallbackUser(store: FallbackAuthStore, u: any): AuthUserRecord {
  const profileRow = store.profiles.find((p) => p.userId === u.id) || null
  const userTitleIds = store.userTitles.filter((ut) => ut.userId === u.id).map((ut) => ut.titleId)
  const ownedTitles = store.titles.filter((t) => userTitleIds.includes(t.id))
  const activeTitle = profileRow?.activeTitleId
    ? store.titles.find((t) => t.id === profileRow.activeTitleId) || null
    : null

  return {
    id: u.id,
    email: u.email || null,
    emailVerifiedAt: u.emailVerifiedAt || null,
    phone: u.phone || null,
    phoneVerifiedAt: u.phoneVerifiedAt || null,
    passwordHash: u.passwordHash || null,
    role: (['admin', 'creator', 'user'].includes(u.role) ? u.role : 'user') as AppRole,
    status: (['active', 'suspended', 'deleted'].includes(u.status) ? u.status : 'active') as AccountStatus,
    mustChangePassword: Boolean(u.mustChangePassword),
    tokenVersion: Number(u.tokenVersion || 1),
    twoFactorEnabled: Boolean(u.twoFactorEnabled),
    twoFactorMethod: u.twoFactorMethod || null,
    twoFactorSecret: u.twoFactorSecret || null,
    deletedAt: u.deletedAt || null,
    purgeAfter: u.purgeAfter || null,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    profile: profileRow ? { ...profileRow, activeTitle } : null,
    providers: store.providers.filter((p) => p.userId === u.id),
    titles: ownedTitles,
  }
}

function hydratePrismaUser(row: any): AuthUserRecord {
  const titles = (row.titles || []).map((ut: any) => ut.title).filter(Boolean)
  const profile = row.profile
    ? {
        ...row.profile,
        settings: typeof row.profile.settings === 'object' && row.profile.settings ? row.profile.settings : {},
        activeTitle: row.profile.activeTitle || null,
        createdAt: row.profile.createdAt?.toISOString(),
        updatedAt: row.profile.updatedAt?.toISOString(),
      }
    : null

  return {
    id: row.id,
    email: row.email || null,
    emailVerifiedAt: row.emailVerifiedAt ? row.emailVerifiedAt.toISOString() : null,
    phone: row.phone || null,
    phoneVerifiedAt: row.phoneVerifiedAt ? row.phoneVerifiedAt.toISOString() : null,
    passwordHash: row.passwordHash || null,
    role: (['admin', 'creator', 'user'].includes(row.role) ? row.role : 'user') as AppRole,
    status: (['active', 'suspended', 'deleted'].includes(row.status) ? row.status : 'active') as AccountStatus,
    mustChangePassword: Boolean(row.mustChangePassword),
    tokenVersion: Number(row.tokenVersion || 1),
    twoFactorEnabled: Boolean(row.twoFactorEnabled),
    twoFactorMethod: row.twoFactorMethod || null,
    twoFactorSecret: row.twoFactorSecret || null,
    deletedAt: row.deletedAt ? row.deletedAt.toISOString() : null,
    purgeAfter: row.purgeAfter ? row.purgeAfter.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    profile,
    providers: (row.providers || []).map((p: any) => ({
      ...p,
      createdAt: p.createdAt.toISOString(),
    })),
    titles,
  }
}

const USER_INCLUDE = {
  profile: { include: { activeTitle: true } },
  providers: true,
  titles: { include: { title: true } },
}

export async function findUserById(id: string): Promise<AuthUserRecord | null> {
  if (!id) return null
  if (await canUseRelationalUsers()) {
    const row = await prisma.user.findUnique({ where: { id }, include: USER_INCLUDE })
    return row ? hydratePrismaUser(row) : null
  }
  const store = getFallbackStore()
  const found = store.users.find((u) => u.id === id)
  return found ? hydrateFallbackUser(store, found) : null
}

export async function findUserByEmail(email: string): Promise<AuthUserRecord | null> {
  const clean = email.trim().toLowerCase()
  if (!clean) return null
  if (await canUseRelationalUsers()) {
    const row = await prisma.user.findUnique({ where: { email: clean }, include: USER_INCLUDE })
    return row ? hydratePrismaUser(row) : null
  }
  const store = getFallbackStore()
  const found = store.users.find((u) => (u.email || '').toLowerCase() === clean)
  return found ? hydrateFallbackUser(store, found) : null
}

export async function findUserByUsername(username: string): Promise<AuthUserRecord | null> {
  const clean = username.trim().toLowerCase()
  if (!clean) return null
  if (await canUseRelationalUsers()) {
    const prof = await prisma.userProfile.findUnique({ where: { username: clean } })
    if (!prof) return null
    return findUserById(prof.userId)
  }
  const store = getFallbackStore()
  const prof = store.profiles.find((p) => (p.username || '').toLowerCase() === clean)
  return prof ? findUserById(prof.userId) : null
}

export async function createUserAccount(input: {
  email?: string | null
  emailVerifiedAt?: Date | null
  phone?: string | null
  phoneVerifiedAt?: Date | null
  passwordHash?: string | null
  role?: AppRole
  mustChangePassword?: boolean
  username: string
  displayName: string
  bio?: string | null
  provider?: { provider: string; providerUserId: string; email?: string | null }
  startingTitleSlug?: string
}): Promise<AuthUserRecord> {
  await ensureBuiltInTitles()
  const cleanEmail = input.email ? input.email.trim().toLowerCase() : null
  const cleanUsername = input.username.trim().toLowerCase()
  const role: AppRole = input.role || 'user'
  const titleSlug =
    input.startingTitleSlug ||
    (role === 'admin' ? 'founder' : role === 'creator' ? 'verified-creator' : 'member')

  if (await canUseRelationalUsers()) {
    const titleRow = await prisma.title.findUnique({ where: { slug: titleSlug } })
    const userId = genId('usr')
    const created = await prisma.user.create({
      data: {
        id: userId,
        email: cleanEmail,
        emailVerifiedAt: input.emailVerifiedAt || null,
        phone: input.phone || null,
        phoneVerifiedAt: input.phoneVerifiedAt || null,
        passwordHash: input.passwordHash || null,
        role,
        status: 'active',
        mustChangePassword: Boolean(input.mustChangePassword),
        tokenVersion: 1,
        profile: {
          create: {
            username: cleanUsername,
            displayName: input.displayName.trim(),
            bio: input.bio || null,
            activeTitleId: titleRow?.id || null,
            settings: {
              language: 'en',
              timezone: 'Asia/Manila',
              theme: 'light',
              notifyEmail: true,
              notifySms: false,
              profileVisibility: 'public',
              showEmail: false,
              showPhone: false,
            },
          },
        },
        ...(input.provider
          ? {
              providers: {
                create: {
                  id: genId('prv'),
                  provider: input.provider.provider,
                  providerUserId: input.provider.providerUserId,
                  email: input.provider.email || cleanEmail,
                },
              },
            }
          : {}),
        ...(titleRow
          ? {
              titles: {
                create: {
                  id: genId('utl'),
                  titleId: titleRow.id,
                  assignedBy: 'system',
                },
              },
            }
          : {}),
      },
      include: USER_INCLUDE,
    })
    return hydratePrismaUser(created)
  }

  const store = getFallbackStore()
  const now = new Date().toISOString()
  const userId = genId('usr')
  const titleRow = store.titles.find((t) => t.slug === titleSlug) || store.titles[0]

  const newUser = {
    id: userId,
    email: cleanEmail,
    emailVerifiedAt: input.emailVerifiedAt ? input.emailVerifiedAt.toISOString() : null,
    phone: input.phone || null,
    phoneVerifiedAt: input.phoneVerifiedAt ? input.phoneVerifiedAt.toISOString() : null,
    passwordHash: input.passwordHash || null,
    role,
    status: 'active',
    mustChangePassword: Boolean(input.mustChangePassword),
    tokenVersion: 1,
    twoFactorEnabled: false,
    twoFactorMethod: null,
    twoFactorSecret: null,
    deletedAt: null,
    purgeAfter: null,
    createdAt: now,
    updatedAt: now,
  }
  store.users.push(newUser)

  store.profiles.push({
    userId,
    username: cleanUsername,
    displayName: input.displayName.trim(),
    avatarUrl: null,
    coverBannerUrl: null,
    bio: input.bio || null,
    activeTitleId: titleRow?.id || null,
    settings: {
      language: 'en',
      timezone: 'Asia/Manila',
      theme: 'light',
      notifyEmail: true,
      notifySms: false,
      profileVisibility: 'public',
      showEmail: false,
      showPhone: false,
    },
    createdAt: now,
    updatedAt: now,
  })

  if (input.provider) {
    store.providers.push({
      id: genId('prv'),
      userId,
      provider: input.provider.provider,
      providerUserId: input.provider.providerUserId,
      email: input.provider.email || cleanEmail,
      createdAt: now,
    })
  }

  if (titleRow) {
    store.userTitles.push({
      id: genId('utl'),
      userId,
      titleId: titleRow.id,
      assignedBy: 'system',
      assignedAt: now,
    })
  }

  saveFallbackStore(store)
  return hydrateFallbackUser(store, newUser)
}

export async function updateUserAuthFields(
  userId: string,
  updates: Partial<{
    email: string | null
    emailVerifiedAt: Date | null
    phone: string | null
    phoneVerifiedAt: Date | null
    passwordHash: string | null
    role: AppRole
    status: AccountStatus
    mustChangePassword: boolean
    incrementTokenVersion: boolean
    twoFactorEnabled: boolean
    twoFactorMethod: string | null
    twoFactorSecret: string | null
    deletedAt: Date | null
    purgeAfter: Date | null
  }>
): Promise<AuthUserRecord | null> {
  if (await canUseRelationalUsers()) {
    const data: any = {}
    if (updates.email !== undefined) data.email = updates.email
    if (updates.emailVerifiedAt !== undefined) data.emailVerifiedAt = updates.emailVerifiedAt
    if (updates.phone !== undefined) data.phone = updates.phone
    if (updates.phoneVerifiedAt !== undefined) data.phoneVerifiedAt = updates.phoneVerifiedAt
    if (updates.passwordHash !== undefined) data.passwordHash = updates.passwordHash
    if (updates.role !== undefined) data.role = updates.role
    if (updates.status !== undefined) data.status = updates.status
    if (updates.mustChangePassword !== undefined) data.mustChangePassword = updates.mustChangePassword
    if (updates.incrementTokenVersion) data.tokenVersion = { increment: 1 }
    if (updates.twoFactorEnabled !== undefined) data.twoFactorEnabled = updates.twoFactorEnabled
    if (updates.twoFactorMethod !== undefined) data.twoFactorMethod = updates.twoFactorMethod
    if (updates.twoFactorSecret !== undefined) data.twoFactorSecret = updates.twoFactorSecret
    if (updates.deletedAt !== undefined) data.deletedAt = updates.deletedAt
    if (updates.purgeAfter !== undefined) data.purgeAfter = updates.purgeAfter

    const row = await prisma.user.update({ where: { id: userId }, data, include: USER_INCLUDE })
    return hydratePrismaUser(row)
  }

  const store = getFallbackStore()
  const idx = store.users.findIndex((u) => u.id === userId)
  if (idx === -1) return null
  const u = { ...store.users[idx] }
  if (updates.email !== undefined) u.email = updates.email
  if (updates.emailVerifiedAt !== undefined) u.emailVerifiedAt = updates.emailVerifiedAt ? updates.emailVerifiedAt.toISOString() : null
  if (updates.phone !== undefined) u.phone = updates.phone
  if (updates.phoneVerifiedAt !== undefined) u.phoneVerifiedAt = updates.phoneVerifiedAt ? updates.phoneVerifiedAt.toISOString() : null
  if (updates.passwordHash !== undefined) u.passwordHash = updates.passwordHash
  if (updates.role !== undefined) u.role = updates.role
  if (updates.status !== undefined) u.status = updates.status
  if (updates.mustChangePassword !== undefined) u.mustChangePassword = updates.mustChangePassword
  if (updates.incrementTokenVersion) u.tokenVersion = Number(u.tokenVersion || 1) + 1
  if (updates.twoFactorEnabled !== undefined) u.twoFactorEnabled = updates.twoFactorEnabled
  if (updates.twoFactorMethod !== undefined) u.twoFactorMethod = updates.twoFactorMethod
  if (updates.twoFactorSecret !== undefined) u.twoFactorSecret = updates.twoFactorSecret
  if (updates.deletedAt !== undefined) u.deletedAt = updates.deletedAt ? updates.deletedAt.toISOString() : null
  if (updates.purgeAfter !== undefined) u.purgeAfter = updates.purgeAfter ? updates.purgeAfter.toISOString() : null
  u.updatedAt = new Date().toISOString()
  store.users[idx] = u
  saveFallbackStore(store)
  return hydrateFallbackUser(store, u)
}

// ─── Refresh Token Storage & Rotation ────────────────────────────────────────

export async function createRefreshTokenRecord(input: {
  userId: string
  tokenHash: string
  familyId: string
  tokenVersion: number
  deviceInfo?: string | null
  ipAddress?: string | null
  expiresAt: Date
}): Promise<RefreshTokenRecord> {
  if (await canUseRelationalUsers()) {
    const row = await prisma.refreshToken.create({
      data: {
        id: genId('rtk'),
        userId: input.userId,
        tokenHash: input.tokenHash,
        familyId: input.familyId,
        tokenVersion: input.tokenVersion,
        deviceInfo: input.deviceInfo || null,
        ipAddress: input.ipAddress || null,
        expiresAt: input.expiresAt,
      },
    })
    return {
      ...row,
      lastActiveAt: row.lastActiveAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }
  }

  const store = getFallbackStore()
  const now = new Date().toISOString()
  const rec: RefreshTokenRecord = {
    id: genId('rtk'),
    userId: input.userId,
    tokenHash: input.tokenHash,
    familyId: input.familyId,
    tokenVersion: input.tokenVersion,
    deviceInfo: input.deviceInfo || null,
    ipAddress: input.ipAddress || null,
    lastActiveAt: now,
    expiresAt: input.expiresAt.toISOString(),
    revokedAt: null,
    replacedByHash: null,
    createdAt: now,
  }
  store.refreshTokens.push(rec)
  saveFallbackStore(store)
  return rec
}

export async function findRefreshTokenByHash(tokenHash: string): Promise<RefreshTokenRecord | null> {
  if (await canUseRelationalUsers()) {
    const row = await prisma.refreshToken.findUnique({ where: { tokenHash } })
    if (!row) return null
    return {
      ...row,
      lastActiveAt: row.lastActiveAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }
  }
  const store = getFallbackStore()
  return store.refreshTokens.find((t) => t.tokenHash === tokenHash) || null
}

export async function markRefreshTokenRevoked(tokenHash: string, replacedByHash?: string | null): Promise<void> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: now, ...(replacedByHash ? { replacedByHash } : {}) },
    })
    return
  }
  const store = getFallbackStore()
  store.refreshTokens = store.refreshTokens.map((t) =>
    t.tokenHash === tokenHash && !t.revokedAt
      ? { ...t, revokedAt: now.toISOString(), ...(replacedByHash ? { replacedByHash } : {}) }
      : t
  )
  saveFallbackStore(store)
}

export async function revokeTokenFamily(familyId: string): Promise<void> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    await prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: now },
    })
    return
  }
  const store = getFallbackStore()
  store.refreshTokens = store.refreshTokens.map((t) =>
    t.familyId === familyId && !t.revokedAt ? { ...t, revokedAt: now.toISOString() } : t
  )
  saveFallbackStore(store)
}

export async function revokeAllUserRefreshTokens(userId: string): Promise<void> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    await prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    })
    return
  }
  const store = getFallbackStore()
  store.refreshTokens = store.refreshTokens.map((t) =>
    t.userId === userId && !t.revokedAt ? { ...t, revokedAt: now.toISOString() } : t
  )
  saveFallbackStore(store)
}

// ─── Password Reset & Email Verification Tokens ───────────────────────────────

export async function createResetOrVerifyToken(input: {
  userId: string
  tokenHash: string
  purpose: 'password_reset' | 'email_verify'
  targetEmail?: string | null
  expiresAt: Date
}): Promise<void> {
  if (await canUseRelationalUsers()) {
    await prisma.passwordResetToken.create({
      data: {
        id: genId('prt'),
        userId: input.userId,
        tokenHash: input.tokenHash,
        purpose: input.purpose,
        targetEmail: input.targetEmail || null,
        expiresAt: input.expiresAt,
      },
    })
    return
  }
  const store = getFallbackStore()
  store.resetTokens.push({
    id: genId('prt'),
    userId: input.userId,
    tokenHash: input.tokenHash,
    purpose: input.purpose,
    targetEmail: input.targetEmail || null,
    expiresAt: input.expiresAt.toISOString(),
    usedAt: null,
    createdAt: new Date().toISOString(),
  })
  saveFallbackStore(store)
}

export async function findValidResetOrVerifyToken(
  tokenHash: string,
  purpose: 'password_reset' | 'email_verify'
): Promise<PasswordResetTokenRecord | null> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    const row = await prisma.passwordResetToken.findUnique({ where: { tokenHash } })
    if (!row || row.purpose !== purpose || row.usedAt || row.expiresAt <= now) return null
    return {
      ...row,
      purpose: row.purpose as any,
      expiresAt: row.expiresAt.toISOString(),
      usedAt: null,
      createdAt: row.createdAt.toISOString(),
    }
  }
  const store = getFallbackStore()
  const rec = store.resetTokens.find((t) => t.tokenHash === tokenHash && t.purpose === purpose)
  if (!rec || rec.usedAt || new Date(rec.expiresAt) <= now) return null
  return rec
}

export async function consumeResetOrVerifyToken(tokenHash: string): Promise<void> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    await prisma.passwordResetToken.updateMany({
      where: { tokenHash, usedAt: null },
      data: { usedAt: now },
    })
    return
  }
  const store = getFallbackStore()
  store.resetTokens = store.resetTokens.map((t) =>
    t.tokenHash === tokenHash ? { ...t, usedAt: now.toISOString() } : t
  )
  saveFallbackStore(store)
}

// ─── Login Attempts & Audit Logs ─────────────────────────────────────────────

export async function insertLoginAttempt(input: {
  userId?: string | null
  identifier: string
  method: string
  ipAddress?: string | null
  userAgent?: string | null
  success: boolean
  failureReason?: string | null
}): Promise<void> {
  if (await canUseRelationalUsers()) {
    await prisma.loginAttempt.create({
      data: {
        id: genId('lga'),
        userId: input.userId || null,
        identifier: input.identifier,
        method: input.method,
        ipAddress: input.ipAddress || null,
        userAgent: input.userAgent || null,
        success: input.success,
        failureReason: input.failureReason || null,
      },
    }).catch(() => {})
    return
  }
  const store = getFallbackStore()
  store.loginAttempts.unshift({
    id: genId('lga'),
    userId: input.userId || null,
    identifier: input.identifier,
    method: input.method,
    ipAddress: input.ipAddress || null,
    userAgent: input.userAgent || null,
    success: input.success,
    failureReason: input.failureReason || null,
    createdAt: new Date().toISOString(),
  })
  store.loginAttempts = store.loginAttempts.slice(0, 500)
  saveFallbackStore(store)
}

export async function countRecentFailedAttempts(identifier: string, ipAddress: string | null, windowMinutes = 15): Promise<{
  byIdentifier: number
  byIp: number
  lastFailedAt: Date | null
}> {
  const since = new Date(Date.now() - windowMinutes * 60 * 1000)
  if (await canUseRelationalUsers()) {
    const [identRows, ipRows] = await Promise.all([
      prisma.loginAttempt.findMany({
        where: { identifier, success: false, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
      ipAddress
        ? prisma.loginAttempt.findMany({
            where: { ipAddress, success: false, createdAt: { gte: since } },
            select: { createdAt: true },
          })
        : Promise.resolve([]),
    ])
    return {
      byIdentifier: identRows.length,
      byIp: ipRows.length,
      lastFailedAt: identRows[0]?.createdAt || null,
    }
  }
  const store = getFallbackStore()
  const identRows = store.loginAttempts.filter(
    (a) => a.identifier === identifier && !a.success && new Date(a.createdAt) >= since
  )
  const ipRows = ipAddress
    ? store.loginAttempts.filter(
        (a) => a.ipAddress === ipAddress && !a.success && new Date(a.createdAt) >= since
      )
    : []
  return {
    byIdentifier: identRows.length,
    byIp: ipRows.length,
    lastFailedAt: identRows[0] ? new Date(identRows[0].createdAt) : null,
  }
}

export async function insertAuditLog(input: {
  actorUserId?: string | null
  targetUserId?: string | null
  action: string
  details?: Record<string, any> | null
  ipAddress?: string | null
}): Promise<void> {
  if (await canUseRelationalUsers()) {
    await prisma.auditLog.create({
      data: {
        id: genId('aud'),
        actorUserId: input.actorUserId || null,
        targetUserId: input.targetUserId || null,
        action: input.action,
        details: input.details || undefined,
        ipAddress: input.ipAddress || null,
      },
    }).catch(() => {})
    return
  }
  const store = getFallbackStore()
  store.auditLogs.unshift({
    id: genId('aud'),
    actorUserId: input.actorUserId || null,
    targetUserId: input.targetUserId || null,
    action: input.action,
    details: input.details || null,
    ipAddress: input.ipAddress || null,
    createdAt: new Date().toISOString(),
  })
  store.auditLogs = store.auditLogs.slice(0, 1000)
  saveFallbackStore(store)
}

export async function listUserActiveSessions(userId: string): Promise<RefreshTokenRecord[]> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    const rows = await prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now } },
      orderBy: { lastActiveAt: 'desc' },
    })
    return rows.map((row) => ({
      ...row,
      lastActiveAt: row.lastActiveAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }))
  }
  const store = getFallbackStore()
  return (store.refreshTokens || [])
    .filter((t: any) => t.userId === userId && !t.revokedAt && new Date(t.expiresAt) > now)
    .sort((a: any, b: any) => (b.lastActiveAt || '').localeCompare(a.lastActiveAt || ''))
}

export async function revokeUserRefreshTokenById(userId: string, tokenId: string): Promise<boolean> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    const res = await prisma.refreshToken.updateMany({
      where: { id: tokenId, userId, revokedAt: null },
      data: { revokedAt: now },
    })
    return res.count > 0
  }
  const store = getFallbackStore()
  let changed = false
  store.refreshTokens = (store.refreshTokens || []).map((t: any) => {
    if (t.id === tokenId && t.userId === userId && !t.revokedAt) {
      changed = true
      return { ...t, revokedAt: now.toISOString() }
    }
    return t
  })
  if (changed) saveFallbackStore(store)
  return changed
}

export async function findUserByPhone(phone: string): Promise<AuthUserRecord | null> {
  const clean = phone.trim()
  if (!clean) return null
  if (await canUseRelationalUsers()) {
    const row = await prisma.user.findUnique({ where: { phone: clean }, include: USER_INCLUDE })
    return row ? hydratePrismaUser(row) : null
  }
  const store = getFallbackStore()
  const found = store.users.find((u) => u.phone === clean)
  return found ? hydrateFallbackUser(store, found) : null
}

export async function findUserByProvider(
  provider: string,
  providerUserId: string
): Promise<AuthUserRecord | null> {
  if (!provider || !providerUserId) return null
  if (await canUseRelationalUsers()) {
    const link = await prisma.authProvider.findUnique({
      where: { provider_providerUserId: { provider, providerUserId } },
    })
    if (!link) return null
    return findUserById(link.userId)
  }
  const store = getFallbackStore()
  const link = (store.providers || []).find(
    (p: any) => p.provider === provider && p.providerUserId === providerUserId
  )
  return link ? findUserById(link.userId) : null
}

export function countUserLoginMethods(user: AuthUserRecord): number {
  let count = 0
  if (user.passwordHash) count++
  const externalProviders = new Set(
    (user.providers || [])
      .map((p) => p.provider)
      .filter((p) => p === 'google' || p === 'facebook' || p === 'phone')
  )
  if (user.phone && user.phoneVerifiedAt) externalProviders.add('phone')
  count += externalProviders.size
  return count
}

export async function linkProviderToUser(input: {
  userId: string
  provider: 'google' | 'facebook' | 'phone' | 'email'
  providerUserId: string
  email?: string | null
}): Promise<{ ok: boolean; error?: string }> {
  const existingOwner = await findUserByProvider(input.provider, input.providerUserId)
  if (existingOwner && existingOwner.id !== input.userId) {
    return {
      ok: false,
      error: `This ${input.provider} account is already linked to another user.`,
    }
  }
  if (existingOwner && existingOwner.id === input.userId) {
    return { ok: true }
  }

  if (await canUseRelationalUsers()) {
    await prisma.authProvider.create({
      data: {
        id: genId('prv'),
        userId: input.userId,
        provider: input.provider,
        providerUserId: input.providerUserId,
        email: input.email || null,
      },
    })
    return { ok: true }
  }

  const store = getFallbackStore()
  store.providers.push({
    id: genId('prv'),
    userId: input.userId,
    provider: input.provider,
    providerUserId: input.providerUserId,
    email: input.email || null,
    createdAt: new Date().toISOString(),
  })
  saveFallbackStore(store)
  return { ok: true }
}

export async function unlinkProviderFromUser(
  userId: string,
  provider: string
): Promise<{ ok: boolean; error?: string }> {
  if (!['google', 'facebook', 'phone'].includes(provider)) {
    return { ok: false, error: 'Unsupported provider to unlink.' }
  }

  const user = await findUserById(userId)
  if (!user) return { ok: false, error: 'User not found.' }

  const hasLinked =
    user.providers.some((p) => p.provider === provider) ||
    (provider === 'phone' && Boolean(user.phone))

  if (!hasLinked) {
    return { ok: false, error: `${provider} is not currently linked to your account.` }
  }

  if (countUserLoginMethods(user) <= 1) {
    return {
      ok: false,
      error: 'Cannot unlink your last remaining login method. Add a password or another sign-in method first.',
    }
  }

  if (await canUseRelationalUsers()) {
    await prisma.authProvider.deleteMany({
      where: { userId, provider },
    })
    if (provider === 'phone') {
      await prisma.user.update({
        where: { id: userId },
        data: { phone: null, phoneVerifiedAt: null },
      })
    }
    return { ok: true }
  }

  const store = getFallbackStore()
  store.providers = (store.providers || []).filter(
    (p: any) => !(p.userId === userId && p.provider === provider)
  )
  if (provider === 'phone') {
    const idx = store.users.findIndex((u: any) => u.id === userId)
    if (idx !== -1) {
      store.users[idx] = { ...store.users[idx], phone: null, phoneVerifiedAt: null }
    }
  }
  saveFallbackStore(store)
  return { ok: true }
}

export function sanitizePublicUser(user: AuthUserRecord) {
  return {
    id: user.id,
    email: user.email,
    emailVerified: Boolean(user.emailVerifiedAt),
    phone: user.phone,
    phoneVerified: Boolean(user.phoneVerifiedAt),
    role: user.role,
    status: user.status,
    mustChangePassword: user.mustChangePassword,
    twoFactorEnabled: user.twoFactorEnabled,
    twoFactorMethod: user.twoFactorMethod,
    username: user.profile?.username || null,
    displayName: user.profile?.displayName || null,
    avatarUrl: user.profile?.avatarUrl || null,
    coverBannerUrl: user.profile?.coverBannerUrl || null,
    bio: user.profile?.bio || null,
    activeTitle: user.profile?.activeTitle || null,
    titles: user.titles || [],
    providers: user.providers.map((p) => p.provider),
    hasPassword: Boolean(user.passwordHash),
    createdAt: user.createdAt,
  }
}

export type OtpCodeRecord = {
  id: string
  userId: string | null
  phone: string
  purpose: string
  codeHash: string
  attempts: number
  locked: boolean
  ipAddress: string | null
  expiresAt: string
  consumedAt: string | null
  createdAt: string
}

export async function countRecentOtpRequests(
  phone: string,
  ipAddress: string | null,
  windowMinutes = 15
): Promise<{
  byPhone: number
  byIp: number
  oldestPhoneCreatedAt: Date | null
  latestPhoneCreatedAt: Date | null
}> {
  const since = new Date(Date.now() - windowMinutes * 60 * 1000)

  if (await canUseRelationalUsers()) {
    const phoneRows = await prisma.otpCode.findMany({
      where: { phone, createdAt: { gte: since } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    })
    const byIp = ipAddress
      ? await prisma.otpCode.count({ where: { ipAddress, createdAt: { gte: since } } })
      : 0

    return {
      byPhone: phoneRows.length,
      byIp,
      oldestPhoneCreatedAt: phoneRows[0]?.createdAt || null,
      latestPhoneCreatedAt: phoneRows[phoneRows.length - 1]?.createdAt || null,
    }
  }

  const store = getFallbackStore()
  const sinceMs = since.getTime()
  const phoneRows = (store.otpCodes || [])
    .filter((o: any) => o.phone === phone && new Date(o.createdAt).getTime() >= sinceMs)
    .sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())

  const byIp = ipAddress
    ? (store.otpCodes || []).filter(
        (o: any) => o.ipAddress === ipAddress && new Date(o.createdAt).getTime() >= sinceMs
      ).length
    : 0

  return {
    byPhone: phoneRows.length,
    byIp,
    oldestPhoneCreatedAt: phoneRows[0] ? new Date(phoneRows[0].createdAt) : null,
    latestPhoneCreatedAt: phoneRows.length > 0 ? new Date(phoneRows[phoneRows.length - 1].createdAt) : null,
  }
}

export async function createOtpCodeRecord(input: {
  userId?: string | null
  phone: string
  purpose: string
  codeHash: string
  ipAddress?: string | null
  expiresAt: Date
}): Promise<OtpCodeRecord> {
  const now = new Date()

  if (await canUseRelationalUsers()) {
    // Mark any earlier unconsumed codes for the same (phone, purpose) as superseded
    await prisma.otpCode.updateMany({
      where: {
        phone: input.phone,
        purpose: input.purpose,
        consumedAt: null,
      },
      data: { consumedAt: now },
    })

    const created = await prisma.otpCode.create({
      data: {
        id: genId('otp'),
        userId: input.userId || null,
        phone: input.phone,
        purpose: input.purpose,
        codeHash: input.codeHash,
        ipAddress: input.ipAddress || null,
        expiresAt: input.expiresAt,
      },
    })

    return {
      ...created,
      expiresAt: created.expiresAt.toISOString(),
      consumedAt: created.consumedAt ? created.consumedAt.toISOString() : null,
      createdAt: created.createdAt.toISOString(),
    }
  }

  const store = getFallbackStore()
  const nowIso = now.toISOString()
  store.otpCodes = (store.otpCodes || []).map((o: any) =>
    o.phone === input.phone && o.purpose === input.purpose && !o.consumedAt
      ? { ...o, consumedAt: nowIso }
      : o
  )

  const record: OtpCodeRecord = {
    id: genId('otp'),
    userId: input.userId || null,
    phone: input.phone,
    purpose: input.purpose,
    codeHash: input.codeHash,
    attempts: 0,
    locked: false,
    ipAddress: input.ipAddress || null,
    expiresAt: input.expiresAt.toISOString(),
    consumedAt: null,
    createdAt: nowIso,
  }

  store.otpCodes.push(record)
  saveFallbackStore(store)
  return record
}

export async function findLatestActiveOtpCode(
  phone: string,
  purpose: string
): Promise<OtpCodeRecord | null> {
  if (await canUseRelationalUsers()) {
    const row = await prisma.otpCode.findFirst({
      where: {
        phone,
        purpose,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    })
    if (!row) return null
    return {
      ...row,
      expiresAt: row.expiresAt.toISOString(),
      consumedAt: row.consumedAt ? row.consumedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    }
  }

  const store = getFallbackStore()
  const matches = (store.otpCodes || [])
    .filter((o: any) => o.phone === phone && o.purpose === purpose && !o.consumedAt)
    .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  return matches[0] || null
}

export async function incrementOtpAttempts(
  otpId: string,
  lockNow: boolean
): Promise<OtpCodeRecord | null> {
  if (await canUseRelationalUsers()) {
    const updated = await prisma.otpCode.update({
      where: { id: otpId },
      data: {
        attempts: { increment: 1 },
        locked: lockNow,
      },
    })
    return {
      ...updated,
      expiresAt: updated.expiresAt.toISOString(),
      consumedAt: updated.consumedAt ? updated.consumedAt.toISOString() : null,
      createdAt: updated.createdAt.toISOString(),
    }
  }

  const store = getFallbackStore()
  const idx = (store.otpCodes || []).findIndex((o: any) => o.id === otpId)
  if (idx === -1) return null
  const nextAttempts = (store.otpCodes[idx].attempts || 0) + 1
  store.otpCodes[idx] = {
    ...store.otpCodes[idx],
    attempts: nextAttempts,
    locked: lockNow || Boolean(store.otpCodes[idx].locked),
  }
  saveFallbackStore(store)
  return store.otpCodes[idx]
}

export async function consumeOtpCode(otpId: string): Promise<void> {
  const now = new Date()
  if (await canUseRelationalUsers()) {
    await prisma.otpCode.update({
      where: { id: otpId },
      data: { consumedAt: now },
    })
    return
  }

  const store = getFallbackStore()
  const idx = (store.otpCodes || []).findIndex((o: any) => o.id === otpId)
  if (idx !== -1) {
    store.otpCodes[idx] = { ...store.otpCodes[idx], consumedAt: now.toISOString() }
    saveFallbackStore(store)
  }
}

export async function generateUniqueUsername(base: string): Promise<string> {
  const sanitized = base.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'member'
  const candidate = sanitized.length >= 3 ? sanitized : `user_${sanitized}`
  if (!(await findUserByUsername(candidate))) return candidate
  for (let i = 0; i < 12; i++) {
    const suffix = Math.random().toString(36).slice(2, 6)
    const next = `${candidate.slice(0, 24)}_${suffix}`
    if (!(await findUserByUsername(next))) return next
  }
  return `member_${Date.now().toString(36)}`
}

export type ProfileSettings = {
  language: string
  timezone: string
  theme: 'light' | 'dark'
  notifyEmail: boolean
  notifySms: boolean
  profileVisibility: 'public' | 'members' | 'private'
  showEmail: boolean
  showPhone: boolean
}

export const DEFAULT_PROFILE_SETTINGS: ProfileSettings = {
  language: 'en',
  timezone: 'Asia/Manila',
  theme: 'light',
  notifyEmail: true,
  notifySms: false,
  profileVisibility: 'public',
  showEmail: false,
  showPhone: false,
}

export function normalizeProfileSettings(raw: any): ProfileSettings {
  const obj = raw && typeof raw === 'object' ? raw : {}
  return {
    language: typeof obj.language === 'string' && obj.language.trim() ? obj.language.trim().slice(0, 12) : 'en',
    timezone: typeof obj.timezone === 'string' && obj.timezone.trim() ? obj.timezone.trim().slice(0, 64) : 'Asia/Manila',
    theme: obj.theme === 'dark' ? 'dark' : 'light',
    notifyEmail: typeof obj.notifyEmail === 'boolean' ? obj.notifyEmail : true,
    notifySms: typeof obj.notifySms === 'boolean' ? obj.notifySms : false,
    profileVisibility: ['public', 'members', 'private'].includes(obj.profileVisibility)
      ? obj.profileVisibility
      : 'public',
    showEmail: typeof obj.showEmail === 'boolean' ? obj.showEmail : false,
    showPhone: typeof obj.showPhone === 'boolean' ? obj.showPhone : false,
  }
}

export async function updateUserProfileFields(
  userId: string,
  updates: {
    username?: string
    displayName?: string
    bio?: string | null
    avatarUrl?: string | null
    coverBannerUrl?: string | null
    activeTitleId?: string | null
    settingsPatch?: Partial<ProfileSettings>
  }
): Promise<{ ok: boolean; error?: string; user?: AuthUserRecord }> {
  const existing = await findUserById(userId)
  if (!existing || existing.deletedAt) {
    return { ok: false, error: 'Account not found.' }
  }

  let nextUsername: string | undefined
  if (updates.username !== undefined) {
    const clean = updates.username.trim().toLowerCase()
    if (!/^[a-z0-9_]{3,32}$/.test(clean)) {
      return {
        ok: false,
        error: 'Username must be 3–32 characters using only lowercase letters, numbers, and underscores.',
      }
    }
    const taken = await findUserByUsername(clean)
    if (taken && taken.id !== userId) {
      return { ok: false, error: 'That username is already taken. Please choose another.' }
    }
    nextUsername = clean
  }

  if (updates.displayName !== undefined) {
    const cleanName = updates.displayName.trim()
    if (!cleanName || cleanName.length > 60) {
      return { ok: false, error: 'Display name must be between 1 and 60 characters.' }
    }
  }

  if (updates.activeTitleId !== undefined && updates.activeTitleId !== null) {
    const ownsTitle = existing.titles.some((t) => t.id === updates.activeTitleId)
    if (!ownsTitle) {
      return {
        ok: false,
        error: 'You can only set an active title that has been assigned to your account.',
      }
    }
  }

  const mergedSettings = updates.settingsPatch
    ? normalizeProfileSettings({
        ...(existing.profile?.settings || DEFAULT_PROFILE_SETTINGS),
        ...updates.settingsPatch,
      })
    : undefined

  if (await canUseRelationalUsers()) {
    const data: any = {}
    if (nextUsername !== undefined) data.username = nextUsername
    if (updates.displayName !== undefined) data.displayName = updates.displayName.trim()
    if (updates.bio !== undefined) data.bio = updates.bio ? updates.bio.trim().slice(0, 500) : null
    if (updates.avatarUrl !== undefined) data.avatarUrl = updates.avatarUrl
    if (updates.coverBannerUrl !== undefined) data.coverBannerUrl = updates.coverBannerUrl
    if (updates.activeTitleId !== undefined) data.activeTitleId = updates.activeTitleId
    if (mergedSettings !== undefined) data.settings = mergedSettings

    await prisma.userProfile.upsert({
      where: { userId },
      update: data,
      create: {
        userId,
        username: nextUsername || existing.profile?.username || (await generateUniqueUsername('member')),
        displayName: updates.displayName?.trim() || existing.profile?.displayName || 'ROL-EMS Member',
        bio: updates.bio ? updates.bio.trim().slice(0, 500) : null,
        avatarUrl: updates.avatarUrl ?? null,
        coverBannerUrl: updates.coverBannerUrl ?? null,
        activeTitleId: updates.activeTitleId ?? null,
        settings: mergedSettings || DEFAULT_PROFILE_SETTINGS,
      },
    })

    const updated = await findUserById(userId)
    return { ok: true, user: updated || undefined }
  }

  const store = getFallbackStore()
  let idx = (store.profiles || []).findIndex((p: any) => p.userId === userId)
  const nowIso = new Date().toISOString()
  if (idx === -1) {
    store.profiles.push({
      userId,
      username: nextUsername || `member_${userId.slice(-5)}`,
      displayName: updates.displayName?.trim() || 'ROL-EMS Member',
      bio: updates.bio ? updates.bio.trim().slice(0, 500) : null,
      avatarUrl: updates.avatarUrl ?? null,
      coverBannerUrl: updates.coverBannerUrl ?? null,
      activeTitleId: updates.activeTitleId ?? null,
      settings: mergedSettings || DEFAULT_PROFILE_SETTINGS,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
  } else {
    const cur = { ...store.profiles[idx] }
    if (nextUsername !== undefined) cur.username = nextUsername
    if (updates.displayName !== undefined) cur.displayName = updates.displayName.trim()
    if (updates.bio !== undefined) cur.bio = updates.bio ? updates.bio.trim().slice(0, 500) : null
    if (updates.avatarUrl !== undefined) cur.avatarUrl = updates.avatarUrl
    if (updates.coverBannerUrl !== undefined) cur.coverBannerUrl = updates.coverBannerUrl
    if (updates.activeTitleId !== undefined) cur.activeTitleId = updates.activeTitleId
    if (mergedSettings !== undefined) cur.settings = mergedSettings
    cur.updatedAt = nowIso
    store.profiles[idx] = cur
  }
  saveFallbackStore(store)
  const updated = await findUserById(userId)
  return { ok: true, user: updated || undefined }
}

export async function listUserLoginActivity(
  userId: string,
  limit = 15
): Promise<LoginAttemptRecord[]> {
  if (await canUseRelationalUsers()) {
    const rows = await prisma.loginAttempt.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    })
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      identifier: r.identifier,
      method: r.method,
      ipAddress: r.ipAddress,
      userAgent: r.userAgent,
      success: r.success,
      failureReason: r.failureReason,
      createdAt: r.createdAt.toISOString(),
    }))
  }

  const store = getFallbackStore()
  return (store.loginAttempts || [])
    .filter((a: any) => a.userId === userId)
    .slice(0, limit)
}

export async function getPublicProfileView(
  username: string,
  viewer?: { id: string; role: AppRole } | null
): Promise<
  | { status: 'not_found' }
  | { status: 'restricted'; visibility: 'members' | 'private'; username: string }
  | {
      status: 'ok'
      profile: {
        id: string
        username: string
        displayName: string
        avatarUrl: string | null
        coverBannerUrl: string | null
        bio: string | null
        role: AppRole
        activeTitle: TitleRecord | null
        titles: TitleRecord[]
        email: string | null
        phone: string | null
        createdAt: string
        isOwner: boolean
      }
    }
> {
  const target = await findUserByUsername(username)
  if (!target || target.deletedAt || target.status === 'deleted') {
    return { status: 'not_found' }
  }

  const settings = normalizeProfileSettings(target.profile?.settings)
  const isOwner = Boolean(viewer && viewer.id === target.id)
  const isAdmin = Boolean(viewer && viewer.role === 'admin')

  if (settings.profileVisibility === 'private' && !isOwner && !isAdmin) {
    return {
      status: 'restricted',
      visibility: 'private',
      username: target.profile?.username || username,
    }
  }

  if (settings.profileVisibility === 'members' && !viewer) {
    return {
      status: 'restricted',
      visibility: 'members',
      username: target.profile?.username || username,
    }
  }

  return {
    status: 'ok',
    profile: {
      id: target.id,
      username: target.profile?.username || username,
      displayName: target.profile?.displayName || 'ROL-EMS Member',
      avatarUrl: target.profile?.avatarUrl || null,
      coverBannerUrl: target.profile?.coverBannerUrl || null,
      bio: target.profile?.bio || null,
      role: target.role,
      activeTitle: target.profile?.activeTitle || null,
      titles: target.titles || [],
      email: isOwner || settings.showEmail ? target.email : null,
      phone: isOwner || settings.showPhone ? target.phone : null,
      createdAt: target.createdAt,
      isOwner,
    },
  }
}
