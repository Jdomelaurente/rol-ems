import { prisma, isDatabaseConfigured } from '@/lib/prisma'
import { getLocalStateDocument, setLocalStateDocument } from '@/lib/local-store'
import {
  AppRole,
  AuthUserRecord,
  TitleRecord,
  canUseRelationalUsers,
  ensureBuiltInTitles,
  findUserById,
  invalidateTitlesCache,
  revokeAllUserRefreshTokens,
  sanitizePublicUser,
  updateUserAuthFields,
} from './db'
import { logSecurityEvent } from './audit'

const AUTH_FALLBACK_KEY = '__auth_system_store__'

function getFallbackStore() {
  return (getLocalStateDocument(AUTH_FALLBACK_KEY) as any) || {
    users: [],
    profiles: [],
    providers: [],
    titles: [],
    userTitles: [],
    refreshTokens: [],
    resetTokens: [],
    otpCodes: [],
    loginAttempts: [],
    auditLogs: [],
    creatorApplications: [],
    systemSettings: { allow_creator_applications: true },
  }
}

export async function listAllUsers(params: {
  search?: string
  role?: string
  status?: string
  page?: number
  limit?: number
}): Promise<{
  users: ReturnType<typeof sanitizePublicUser>[]
  total: number
  totalAdmins: number
}> {
  const page = Math.max(1, Number(params.page || 1))
  const limit = Math.min(50, Math.max(1, Number(params.limit || 10)))
  const search = (params.search || '').trim().toLowerCase()

  if (await canUseRelationalUsers()) {
    const where: any = { deletedAt: null }
    if (params.role && ['admin', 'creator', 'user'].includes(params.role)) {
      where.role = params.role
    }
    if (params.status && ['active', 'suspended'].includes(params.status)) {
      where.status = params.status
    }
    if (search) {
      where.OR = [
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { profile: { username: { contains: search, mode: 'insensitive' } } },
        { profile: { displayName: { contains: search, mode: 'insensitive' } } },
      ]
    }

    const [rows, total, totalAdmins] = await Promise.all([
      prisma.user.findMany({
        where,
        include: {
          profile: { include: { activeTitle: true } },
          providers: true,
          titles: { include: { title: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.user.count({ where }),
      prisma.user.count({ where: { role: 'admin', status: 'active', deletedAt: null } }),
    ])

    const hydrated = await Promise.all(rows.map((r) => findUserById(r.id)))
    return {
      users: hydrated.filter((u): u is AuthUserRecord => Boolean(u)).map(sanitizePublicUser),
      total,
      totalAdmins,
    }
  }

  const store = getFallbackStore()
  const activeAdmins = (store.users || []).filter(
    (u: any) => u.role === 'admin' && u.status === 'active' && !u.deletedAt
  ).length

  let matchedIds: string[] = (store.users || [])
    .filter((u: any) => {
      if (u.deletedAt) return false
      if (params.role && params.role !== 'all' && u.role !== params.role) return false
      if (params.status && params.status !== 'all' && u.status !== params.status) return false
      if (search) {
        const prof = (store.profiles || []).find((p: any) => p.userId === u.id)
        const hit =
          (u.email || '').toLowerCase().includes(search) ||
          (u.phone || '').toLowerCase().includes(search) ||
          (prof?.username || '').toLowerCase().includes(search) ||
          (prof?.displayName || '').toLowerCase().includes(search)
        if (!hit) return false
      }
      return true
    })
    .sort((a: any, b: any) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .map((u: any) => u.id)

  const total = matchedIds.length
  const pageIds = matchedIds.slice((page - 1) * limit, page * limit)
  const fullUsers = await Promise.all(pageIds.map((id) => findUserById(id)))
  return {
    users: fullUsers.filter((u): u is AuthUserRecord => Boolean(u)).map(sanitizePublicUser),
    total,
    totalAdmins: activeAdmins,
  }
}

export async function getSystemSetting<T = any>(key: string, defaultValue: T): Promise<T> {
  if (await canUseRelationalUsers()) {
    const row = await prisma.systemSetting.findUnique({ where: { key } }).catch(() => null)
    if (row) return row.value as T
  }
  const store = getFallbackStore()
  if (store.systemSettings && key in store.systemSettings) {
    return store.systemSettings[key] as T
  }
  return defaultValue
}

export async function setSystemSetting(key: string, value: any): Promise<void> {
  if (await canUseRelationalUsers()) {
    await prisma.systemSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    })
    return
  }
  const store = getFallbackStore()
  store.systemSettings = { ...(store.systemSettings || {}), [key]: value }
  setLocalStateDocument(AUTH_FALLBACK_KEY, store)
}

function genAdminId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export async function setUserAccountStatusWithSafety(params: {
  actorUserId: string
  targetUserId: string
  nextStatus: 'active' | 'suspended'
  ipAddress: string | null
}): Promise<{ ok: boolean; error?: string; user?: AuthUserRecord }> {
  const { actorUserId, targetUserId, nextStatus, ipAddress } = params
  const target = await findUserById(targetUserId)
  if (!target || target.deletedAt) {
    return { ok: false, error: 'User not found.' }
  }

  if (actorUserId === targetUserId && nextStatus === 'suspended') {
    return { ok: false, error: 'Safety rule: an admin cannot suspend their own account.' }
  }

  if (target.role === 'admin' && target.status === 'active' && nextStatus === 'suspended') {
    const { totalAdmins } = await listAllUsers({ role: 'admin', status: 'active', limit: 1 })
    if (totalAdmins <= 1) {
      return { ok: false, error: 'Safety rule: the system must keep at least 1 active admin.' }
    }
  }

  if (nextStatus === 'suspended') {
    await revokeAllUserRefreshTokens(targetUserId)
  }

  const updated = await updateUserAuthFields(targetUserId, {
    status: nextStatus,
    incrementTokenVersion: nextStatus === 'suspended',
  })

  await logSecurityEvent({
    actorUserId,
    targetUserId,
    action: nextStatus === 'suspended' ? 'user_suspended' : 'user_reactivated',
    details: { previousStatus: target.status, nextStatus },
    ipAddress,
  })

  return { ok: true, user: updated || undefined }
}

export async function listAllTitles(): Promise<TitleRecord[]> {
  return ensureBuiltInTitles()
}

export async function createCustomTitle(params: {
  actorUserId: string
  name: string
  color: string
  icon?: string | null
  rarity?: string
  ipAddress: string | null
}): Promise<{ ok: boolean; error?: string; title?: TitleRecord }> {
  await ensureBuiltInTitles()
  const cleanName = params.name.trim()
  if (!cleanName || cleanName.length > 40) {
    return { ok: false, error: 'Title name must be between 1 and 40 characters.' }
  }

  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (!slug) {
    return { ok: false, error: 'Title name must contain alphanumeric characters.' }
  }

  const color = /^#[0-9a-fA-F]{6}$/.test(params.color.trim()) ? params.color.trim() : '#1E5336'
  const rarity = ['Common', 'Rare', 'Epic', 'Legendary'].includes(params.rarity || '')
    ? (params.rarity as string)
    : 'Common'
  const icon = params.icon?.trim().slice(0, 8) || null

  if (await canUseRelationalUsers()) {
    const existing = await prisma.title.findUnique({ where: { slug } })
    if (existing) {
      return { ok: false, error: `A title with slug "${slug}" already exists.` }
    }
    const created = await prisma.title.create({
      data: {
        id: genAdminId('ttl'),
        slug,
        name: cleanName,
        color,
        icon,
        rarity,
        builtIn: false,
      },
    })
    invalidateTitlesCache()
    await logSecurityEvent({
      actorUserId: params.actorUserId,
      action: 'title_created',
      details: { titleId: created.id, name: created.name, rarity: created.rarity },
      ipAddress: params.ipAddress,
    })
    return { ok: true, title: { ...created, createdAt: created.createdAt.toISOString() } }
  }

  const store = getFallbackStore()
  if ((store.titles || []).some((t: any) => t.slug === slug)) {
    return { ok: false, error: `A title with slug "${slug}" already exists.` }
  }
  const title: TitleRecord = {
    id: genAdminId('ttl'),
    slug,
    name: cleanName,
    color,
    icon,
    rarity,
    builtIn: false,
    createdAt: new Date().toISOString(),
  }
  store.titles = [...(store.titles || []), title]
  setLocalStateDocument(AUTH_FALLBACK_KEY, store)
  invalidateTitlesCache()

  await logSecurityEvent({
    actorUserId: params.actorUserId,
    action: 'title_created',
    details: { titleId: title.id, name: title.name, rarity: title.rarity },
    ipAddress: params.ipAddress,
  })
  return { ok: true, title }
}

export async function assignTitleToUser(params: {
  actorUserId: string
  targetUserId: string
  titleId: string
  setActive?: boolean
  ipAddress: string | null
}): Promise<{ ok: boolean; error?: string; user?: AuthUserRecord }> {
  await ensureBuiltInTitles()
  const target = await findUserById(params.targetUserId)
  if (!target || target.deletedAt) {
    return { ok: false, error: 'Target user not found.' }
  }

  const allTitles = await ensureBuiltInTitles()
  const title = allTitles.find((t) => t.id === params.titleId || t.slug === params.titleId)
  if (!title) {
    return { ok: false, error: 'Title not found.' }
  }

  if (await canUseRelationalUsers()) {
    await prisma.userTitle.upsert({
      where: { userId_titleId: { userId: target.id, titleId: title.id } },
      update: {},
      create: {
        id: genAdminId('utl'),
        userId: target.id,
        titleId: title.id,
        assignedBy: params.actorUserId,
      },
    })
    if (params.setActive) {
      await prisma.userProfile.updateMany({
        where: { userId: target.id },
        data: { activeTitleId: title.id },
      })
    }
  } else {
    const store = getFallbackStore()
    const already = (store.userTitles || []).some(
      (ut: any) => ut.userId === target.id && ut.titleId === title.id
    )
    if (!already) {
      store.userTitles = [
        ...(store.userTitles || []),
        {
          id: genAdminId('utl'),
          userId: target.id,
          titleId: title.id,
          assignedBy: params.actorUserId,
          assignedAt: new Date().toISOString(),
        },
      ]
    }
    if (params.setActive) {
      store.profiles = (store.profiles || []).map((p: any) =>
        p.userId === target.id ? { ...p, activeTitleId: title.id } : p
      )
    }
    setLocalStateDocument(AUTH_FALLBACK_KEY, store)
  }

  await logSecurityEvent({
    actorUserId: params.actorUserId,
    targetUserId: target.id,
    action: 'title_assigned',
    details: { titleId: title.id, titleName: title.name, setActive: Boolean(params.setActive) },
    ipAddress: params.ipAddress,
  })

  const updated = await findUserById(target.id)
  return { ok: true, user: updated || undefined }
}

export async function removeTitleFromUser(params: {
  actorUserId: string
  targetUserId: string
  titleId: string
  ipAddress: string | null
}): Promise<{ ok: boolean; error?: string; user?: AuthUserRecord }> {
  const target = await findUserById(params.targetUserId)
  if (!target || target.deletedAt) {
    return { ok: false, error: 'Target user not found.' }
  }

  if (await canUseRelationalUsers()) {
    await prisma.userTitle.deleteMany({
      where: { userId: target.id, titleId: params.titleId },
    })
    if (target.profile?.activeTitleId === params.titleId) {
      await prisma.userProfile.updateMany({
        where: { userId: target.id },
        data: { activeTitleId: null },
      })
    }
  } else {
    const store = getFallbackStore()
    store.userTitles = (store.userTitles || []).filter(
      (ut: any) => !(ut.userId === target.id && ut.titleId === params.titleId)
    )
    store.profiles = (store.profiles || []).map((p: any) =>
      p.userId === target.id && p.activeTitleId === params.titleId
        ? { ...p, activeTitleId: null }
        : p
    )
    setLocalStateDocument(AUTH_FALLBACK_KEY, store)
  }

  await logSecurityEvent({
    actorUserId: params.actorUserId,
    targetUserId: target.id,
    action: 'title_removed',
    details: { titleId: params.titleId },
    ipAddress: params.ipAddress,
  })

  const updated = await findUserById(target.id)
  return { ok: true, user: updated || undefined }
}

export async function listAuditLogs(params: {
  action?: string
  page?: number
  limit?: number
}): Promise<{ logs: any[]; total: number }> {
  const page = Math.max(1, Number(params.page || 1))
  const limit = Math.min(50, Math.max(1, Number(params.limit || 20)))
  const actionFilter = (params.action || '').trim()

  if (await canUseRelationalUsers()) {
    const where: any = actionFilter && actionFilter !== 'all' ? { action: actionFilter } : {}
    const [rows, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          actor: { select: { email: true, profile: { select: { username: true, displayName: true } } } },
          target: { select: { email: true, profile: { select: { username: true, displayName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ])

    return {
      logs: rows.map((r) => ({
        id: r.id,
        action: r.action,
        actorUserId: r.actorUserId,
        actorLabel: r.actor?.profile?.displayName || r.actor?.email || r.actorUserId || 'System',
        targetUserId: r.targetUserId,
        targetLabel: r.target?.profile?.displayName || r.target?.email || r.targetUserId || '-',
        details: r.details,
        ipAddress: r.ipAddress,
        createdAt: r.createdAt.toISOString(),
      })),
      total,
    }
  }

  const store = getFallbackStore()
  const filtered = (store.auditLogs || []).filter((l: any) =>
    actionFilter && actionFilter !== 'all' ? l.action === actionFilter : true
  )
  const slice = filtered.slice((page - 1) * limit, page * limit)
  const userLookup = new Map<string, string>()
  for (const u of store.users || []) {
    const prof = (store.profiles || []).find((p: any) => p.userId === u.id)
    userLookup.set(u.id, prof?.displayName || u.email || u.id)
  }

  return {
    logs: slice.map((r: any) => ({
      id: r.id,
      action: r.action,
      actorUserId: r.actorUserId,
      actorLabel: r.actorUserId ? userLookup.get(r.actorUserId) || r.actorUserId : 'System',
      targetUserId: r.targetUserId,
      targetLabel: r.targetUserId ? userLookup.get(r.targetUserId) || r.targetUserId : '-',
      details: r.details,
      ipAddress: r.ipAddress,
      createdAt: r.createdAt,
    })),
    total: filtered.length,
  }
}

export async function createCreatorApplication(params: {
  userId: string
  bio: string
  portfolioUrl?: string | null
}): Promise<{ ok: boolean; error?: string; application?: any }> {
  const allow = await getSystemSetting<boolean>('allow_creator_applications', true)
  if (!allow) {
    return { ok: false, error: 'Creator applications are currently closed by administrators.' }
  }

  const user = await findUserById(params.userId)
  if (!user || user.deletedAt) {
    return { ok: false, error: 'Account not found.' }
  }
  if (user.role === 'creator' || user.role === 'admin') {
    return { ok: false, error: 'Your account already has Creator or Admin access.' }
  }

  const cleanBio = params.bio.trim()
  if (cleanBio.length < 10) {
    return { ok: false, error: 'Please write at least 10 characters explaining what you plan to host or create.' }
  }

  if (await canUseRelationalUsers()) {
    const pending = await prisma.creatorApplication.findFirst({
      where: { userId: user.id, status: 'pending' },
    })
    if (pending) {
      return { ok: false, error: 'You already have a pending Creator application under review.' }
    }
    const created = await prisma.creatorApplication.create({
      data: {
        id: genAdminId('capp'),
        userId: user.id,
        bio: cleanBio.slice(0, 600),
        portfolioUrl: params.portfolioUrl?.trim().slice(0, 300) || null,
        status: 'pending',
      },
    })
    return {
      ok: true,
      application: {
        ...created,
        createdAt: created.createdAt.toISOString(),
        reviewedAt: created.reviewedAt ? created.reviewedAt.toISOString() : null,
      },
    }
  }

  const store = getFallbackStore()
  const pending = (store.creatorApplications || []).find(
    (a: any) => a.userId === user.id && a.status === 'pending'
  )
  if (pending) {
    return { ok: false, error: 'You already have a pending Creator application under review.' }
  }
  const app = {
    id: genAdminId('capp'),
    userId: user.id,
    bio: cleanBio.slice(0, 600),
    portfolioUrl: params.portfolioUrl?.trim().slice(0, 300) || null,
    status: 'pending',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date().toISOString(),
  }
  store.creatorApplications = [app, ...(store.creatorApplications || [])]
  setLocalStateDocument(AUTH_FALLBACK_KEY, store)
  return { ok: true, application: app }
}

export async function listCreatorApplications(userId?: string): Promise<any[]> {
  if (await canUseRelationalUsers()) {
    const rows = await prisma.creatorApplication.findMany({
      where: userId ? { userId } : undefined,
      include: {
        user: { select: { email: true, role: true, profile: { select: { username: true, displayName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      userEmail: r.user?.email || null,
      username: r.user?.profile?.username || null,
      displayName: r.user?.profile?.displayName || r.user?.email || r.userId,
      currentRole: r.user?.role || 'user',
      bio: r.bio,
      portfolioUrl: r.portfolioUrl,
      status: r.status,
      reviewedBy: r.reviewedBy,
      reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }))
  }

  const store = getFallbackStore()
  const apps = (store.creatorApplications || []).filter((a: any) => (userId ? a.userId === userId : true))
  return apps.map((r: any) => {
    const u = (store.users || []).find((x: any) => x.id === r.userId)
    const prof = (store.profiles || []).find((p: any) => p.userId === r.userId)
    return {
      ...r,
      userEmail: u?.email || null,
      username: prof?.username || null,
      displayName: prof?.displayName || u?.email || r.userId,
      currentRole: u?.role || 'user',
    }
  })
}

export async function reviewCreatorApplication(params: {
  actorUserId: string
  applicationId: string
  decision: 'approved' | 'rejected'
  ipAddress: string | null
}): Promise<{ ok: boolean; error?: string; application?: any }> {
  const { actorUserId, applicationId, decision, ipAddress } = params
  const now = new Date()

  let appRecord: any = null
  if (await canUseRelationalUsers()) {
    appRecord = await prisma.creatorApplication.findUnique({ where: { id: applicationId } })
    if (!appRecord) return { ok: false, error: 'Application not found.' }
    if (appRecord.status !== 'pending') {
      return { ok: false, error: 'This application has already been reviewed.' }
    }
    appRecord = await prisma.creatorApplication.update({
      where: { id: applicationId },
      data: { status: decision, reviewedBy: actorUserId, reviewedAt: now },
    })
  } else {
    const store = getFallbackStore()
    const idx = (store.creatorApplications || []).findIndex((a: any) => a.id === applicationId)
    if (idx === -1) return { ok: false, error: 'Application not found.' }
    if (store.creatorApplications[idx].status !== 'pending') {
      return { ok: false, error: 'This application has already been reviewed.' }
    }
    store.creatorApplications[idx] = {
      ...store.creatorApplications[idx],
      status: decision,
      reviewedBy: actorUserId,
      reviewedAt: now.toISOString(),
    }
    appRecord = store.creatorApplications[idx]
    setLocalStateDocument(AUTH_FALLBACK_KEY, store)
  }

  if (decision === 'approved') {
    const { changeUserRoleWithSafety } = await import('./rbac')
    await changeUserRoleWithSafety({
      actorUserId,
      targetUserId: appRecord.userId,
      nextRole: 'creator',
      ipAddress,
    })
    await assignTitleToUser({
      actorUserId,
      targetUserId: appRecord.userId,
      titleId: 'title-verified-creator',
      setActive: true,
      ipAddress,
    })
  }

  await logSecurityEvent({
    actorUserId,
    targetUserId: appRecord.userId,
    action: decision === 'approved' ? 'creator_app_approved' : 'creator_app_rejected',
    details: { applicationId },
    ipAddress,
  })

  return { ok: true, application: appRecord }
}
