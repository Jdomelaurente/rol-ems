'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import {
  Users,
  ShieldCheck,
  Search,
  Award,
  FileText,
  Sparkles,
  CheckCircle2,
  XCircle,
  Ban,
  RotateCcw,
  Plus,
  Trash2,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable'
import { Button } from '@/components/ui/ActionButton'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Toast } from '@/components/ui/Toast'
import { Tabs } from '@/components/ui/Tabs'
import { Avatar } from '@/components/ui/Avatar'
import { Badge, RoleBadge, TitleBadge } from '@/components/ui/Badge'

interface MemberRow {
  id: string
  email: string | null
  phone: string | null
  role: 'admin' | 'creator' | 'user'
  status: 'active' | 'suspended' | 'deleted'
  username: string | null
  displayName: string | null
  avatarUrl: string | null
  activeTitle: { id: string; name: string; color: string; icon: string | null; rarity: string } | null
  titles: { id: string; name: string; color: string; icon: string | null; rarity: string }[]
  createdAt: string
}

interface TitleOption {
  id: string
  slug: string
  name: string
  color: string
  icon: string | null
  rarity: string
  builtIn: boolean
}

interface CreatorAppRow {
  id: string
  userId: string
  displayName: string
  username: string | null
  userEmail: string | null
  currentRole: string
  bio: string
  portfolioUrl: string | null
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
}

interface AuditRow {
  id: string
  action: string
  actorLabel: string
  targetLabel: string
  details: any
  ipAddress: string | null
  createdAt: string
}

interface LegacyStaffRow {
  id: number
  username: string
  role: string
  name: string | null
  createdAt: string
}

export default function AdminUsersPanelPage() {
  const { user: currentUser } = useAuth()

  const [activeTab, setActiveTab] = useState<'members' | 'applications' | 'audit' | 'staff'>('members')
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null)

  // Members state
  const [members, setMembers] = useState<MemberRow[]>([])
  const [allTitles, setAllTitles] = useState<TitleOption[]>([])
  const [totalMembers, setTotalMembers] = useState(0)
  const [totalAdmins, setTotalAdmins] = useState(0)
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'creator' | 'user'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all')
  const [loadingMembers, setLoadingMembers] = useState(true)

  // Role modal
  const [roleModalUser, setRoleModalUser] = useState<MemberRow | null>(null)
  const [nextRole, setNextRole] = useState<'admin' | 'creator' | 'user'>('user')
  const [savingRole, setSavingRole] = useState(false)

  // Suspend modal
  const [statusModalUser, setStatusModalUser] = useState<MemberRow | null>(null)
  const [savingStatus, setSavingStatus] = useState(false)

  // Titles assign modal
  const [titleModalUser, setTitleModalUser] = useState<MemberRow | null>(null)
  const [selectedTitleId, setSelectedTitleId] = useState('')
  const [setAssignedActive, setSetAssignedActive] = useState(true)
  const [savingTitle, setSavingTitle] = useState(false)

  // Creator Applications
  const [allowApplications, setAllowApplications] = useState(true)
  const [applications, setApplications] = useState<CreatorAppRow[]>([])
  const [loadingApps, setLoadingApps] = useState(false)

  // Audit logs
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([])
  const [auditTotal, setAuditTotal] = useState(0)
  const [auditPage, setAuditPage] = useState(1)
  const [auditActionFilter, setAuditActionFilter] = useState('all')

  // Legacy Staff state
  const [staffRows, setStaffRows] = useState<LegacyStaffRow[]>([])
  const [staffModalOpen, setStaffModalOpen] = useState(false)
  const [staffUsername, setStaffUsername] = useState('')
  const [staffPassword, setStaffPassword] = useState('')
  const [staffName, setStaffName] = useState('')
  const [staffRole, setStaffRole] = useState<'pickleball_admin' | 'pickleball_staff' | 'super_admin'>('pickleball_admin')

  const loadMembers = useCallback(async () => {
    setLoadingMembers(true)
    try {
      const sp = new URLSearchParams({
        page: String(page),
        limit: '10',
        role: roleFilter,
        status: statusFilter,
        search,
      })
      const res = await fetch(`/api/admin/members?${sp.toString()}`, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.ok) {
        setMembers(Array.isArray(data.users) ? data.users : [])
        setTotalMembers(Number(data.total || 0))
        setTotalAdmins(Number(data.totalAdmins || 0))
        setAllTitles(Array.isArray(data.titles) ? data.titles : [])
      }
    } finally {
      setLoadingMembers(false)
    }
  }, [page, roleFilter, statusFilter, search])

  const loadApplications = useCallback(async () => {
    setLoadingApps(true)
    try {
      const res = await fetch('/api/admin/creator-applications', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.ok) {
        setAllowApplications(Boolean(data.allowCreatorApplications))
        setApplications(Array.isArray(data.applications) ? data.applications : [])
      }
    } finally {
      setLoadingApps(false)
    }
  }, [])

  const loadAuditLogs = useCallback(async () => {
    const sp = new URLSearchParams({
      action: auditActionFilter,
      page: String(auditPage),
      limit: '15',
    })
    const res = await fetch(`/api/admin/audit-logs?${sp.toString()}`, { cache: 'no-store' })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.ok) {
      setAuditLogs(Array.isArray(data.logs) ? data.logs : [])
      setAuditTotal(Number(data.total || 0))
    }
  }, [auditActionFilter, auditPage])

  const loadLegacyStaff = useCallback(async () => {
    const res = await fetch('/api/admin/users', { cache: 'no-store' })
    const data = await res.json().catch(() => [])
    if (res.ok && Array.isArray(data)) {
      setStaffRows(data)
    }
  }, [])

  useEffect(() => {
    loadMembers()
  }, [loadMembers])

  useEffect(() => {
    if (activeTab === 'applications') loadApplications()
    if (activeTab === 'audit') loadAuditLogs()
    if (activeTab === 'staff') loadLegacyStaff()
  }, [activeTab, loadApplications, loadAuditLogs, loadLegacyStaff])

  const handleConfirmRoleChange = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!roleModalUser) return
    setSavingRole(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/members/${encodeURIComponent(roleModalUser.id)}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not update role.' })
        return
      }
      setRoleModalUser(null)
      setFeedback({ type: 'success', text: data.message || 'Role updated and audit logged.' })
      loadMembers()
    } finally {
      setSavingRole(false)
    }
  }

  const handleConfirmStatusChange = async () => {
    if (!statusModalUser) return
    const nextStatus = statusModalUser.status === 'suspended' ? 'active' : 'suspended'
    setSavingStatus(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/admin/members/${encodeURIComponent(statusModalUser.id)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not update status.' })
        return
      }
      setStatusModalUser(null)
      setFeedback({ type: 'success', text: data.message || 'Account status updated.' })
      loadMembers()
    } finally {
      setSavingStatus(false)
    }
  }

  const handleAssignTitle = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!titleModalUser || !selectedTitleId) return
    setSavingTitle(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/admin/titles/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: titleModalUser.id,
          titleId: selectedTitleId,
          setActive: setAssignedActive,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Failed to assign title.' })
        return
      }
      setTitleModalUser((prev) =>
        prev
          ? {
              ...prev,
              titles: data.user.titles,
              activeTitle: data.user.activeTitle,
            }
          : null
      )
      setFeedback({ type: 'success', text: 'Title assigned to user.' })
      loadMembers()
    } finally {
      setSavingTitle(false)
    }
  }

  const handleRemoveUserTitle = async (userId: string, titleId: string) => {
    const res = await fetch('/api/admin/titles/assign', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, titleId }),
    })
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.user) {
      setTitleModalUser((prev) =>
        prev ? { ...prev, titles: data.user.titles, activeTitle: data.user.activeTitle } : null
      )
      setFeedback({ type: 'info', text: 'Title removed from user.' })
      loadMembers()
    }
  }

  const handleToggleApplications = async () => {
    const nextVal = !allowApplications
    const res = await fetch('/api/admin/creator-applications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allowCreatorApplications: nextVal }),
    })
    if (res.ok) {
      setAllowApplications(nextVal)
      setFeedback({
        type: 'info',
        text: `Creator applications ${nextVal ? 'enabled' : 'paused'} across the platform.`,
      })
    }
  }

  const handleReviewApplication = async (applicationId: string, decision: 'approved' | 'rejected') => {
    const res = await fetch('/api/admin/creator-applications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId, decision }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Could not process application.' })
      return
    }
    setFeedback({ type: 'success', text: data.message })
    loadApplications()
    loadMembers()
  }

  const handleCreateLegacyStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: staffUsername,
        password: staffPassword,
        role: staffRole,
        name: staffName,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Could not create staff user.' })
      return
    }
    setStaffModalOpen(false)
    setStaffUsername('')
    setStaffPassword('')
    setStaffName('')
    setFeedback({ type: 'success', text: `Staff user "${data.username}" created.` })
    loadLegacyStaff()
  }

  const handleDeleteLegacyStaff = async (row: LegacyStaffRow) => {
    if (!confirm(`Remove staff account "${row.username}"?`)) return
    const res = await fetch(`/api/admin/users?id=${row.id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.error || 'Could not delete staff user.' })
      return
    }
    setFeedback({ type: 'info', text: `Staff account "${row.username}" removed.` })
    loadLegacyStaff()
  }

  const memberColumns: DataTableColumn<MemberRow>[] = [
    {
      key: 'member',
      header: 'Member',
      render: (u) => (
        <div className="flex items-center gap-2.5">
          <Avatar src={u.avatarUrl} name={u.displayName || u.username} size="sm" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-bold text-[#1E5336]">{u.displayName || 'Unnamed'}</span>
              {u.activeTitle && (
                <TitleBadge
                  name={u.activeTitle.name}
                  color={u.activeTitle.color}
                  icon={u.activeTitle.icon}
                  rarity={u.activeTitle.rarity}
                />
              )}
            </div>
            {u.username ? (
              <Link href={`/u/${encodeURIComponent(u.username)}`} className="text-[11px] font-mono text-[#6B756B] hover:underline">
                @{u.username}
              </Link>
            ) : (
              <span className="text-[11px] text-[#6B756B]">{u.id}</span>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Email / Phone',
      render: (u) => (
        <div className="text-[11px] text-[#6B756B] space-y-0.5">
          <p>{u.email || '-'}</p>
          <p>{u.phone || ''}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (u) => <RoleBadge role={u.role} />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (u) => (
        <Badge variant={u.status === 'active' ? 'success' : 'danger'}>
          {u.status}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) => {
        const isSelf = currentUser?.id === u.id
        const isLastAdmin = u.role === 'admin' && totalAdmins <= 1
        return (
          <div className="inline-flex flex-wrap justify-end gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setRoleModalUser(u)
                setNextRole(u.role)
              }}
            >
              Role
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setTitleModalUser(u)
                setSelectedTitleId(allTitles[0]?.id || '')
              }}
            >
              Titles ({u.titles?.length || 0})
            </Button>
            <Button
              type="button"
              size="sm"
              variant={u.status === 'suspended' ? 'secondary' : 'danger'}
              disabled={isSelf || isLastAdmin}
              onClick={() => setStatusModalUser(u)}
            >
              {u.status === 'suspended' ? (
                <>
                  <RotateCcw size={12} /> Reactivate
                </>
              ) : (
                <>
                  <Ban size={12} /> Suspend
                </>
              )}
            </Button>
          </div>
        )
      },
    },
  ]

  const auditColumns: DataTableColumn<AuditRow>[] = [
    {
      key: 'when',
      header: 'Timestamp',
      render: (r) => <span className="text-[11px] text-[#6B756B]">{new Date(r.createdAt).toLocaleString()}</span>,
    },
    {
      key: 'actor',
      header: 'Actor',
      render: (r) => <span className="font-semibold text-[#222222]">{r.actorLabel}</span>,
    },
    {
      key: 'action',
      header: 'Event',
      render: (r) => <Badge variant="default">{r.action}</Badge>,
    },
    {
      key: 'target',
      header: 'Target',
      render: (r) => <span className="text-xs text-[#222222]">{r.targetLabel}</span>,
    },
    {
      key: 'details',
      header: 'Details',
      render: (r) => (
        <span className="font-mono text-[10px] text-[#6B756B]">
          {r.details ? JSON.stringify(r.details) : '-'}
        </span>
      ),
    },
  ]

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-7">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E1A728]">
              Admin Governance &amp; RBAC
            </p>
            <h1 className="mt-1 font-serif text-3xl text-[#1E5336]">Users, Roles, Titles &amp; Audit</h1>
            <p className="mt-1 text-xs text-[#6B756B]">
              Manage platform accounts, role promotions, suspensions, creator applications, custom titles, and audit logs.
            </p>
          </div>
          <Link
            href="/admin/titles"
            className="inline-flex items-center gap-2 border border-[#1E5336]/30 bg-white px-4 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336] hover:bg-[#1E5336]/5"
          >
            <Award size={14} /> Manage Custom Titles
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-7 space-y-6">
        {feedback && (
          <Toast
            variant={feedback.type}
            message={feedback.text}
            onDismiss={() => setFeedback(null)}
          />
        )}

        <Tabs
          tabs={[
            { id: 'members', label: `Platform Users (${totalMembers})` },
            { id: 'applications', label: 'Creator Applications' },
            { id: 'audit', label: 'Audit Logs' },
            { id: 'staff', label: 'Staff Logins' },
          ]}
          activeTab={activeTab}
          onChange={(id) => setActiveTab(id as any)}
        />

        {/* TAB 1: PLATFORM USERS */}
        {activeTab === 'members' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 border border-[#222222]/15 bg-[#FDFBF7] p-4">
              <div className="sm:col-span-2 relative">
                <Search size={14} className="absolute left-3 top-3 text-[#6B756B]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value)
                    setPage(1)
                  }}
                  placeholder="Search by name, @username, email, or phone..."
                  className="w-full border border-[#222222]/20 bg-white pl-9 pr-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>
              <select
                aria-label="Filter by role"
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value as any)
                  setPage(1)
                }}
                className="border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
              >
                <option value="all">All Roles</option>
                <option value="admin">Admin</option>
                <option value="creator">Creator</option>
                <option value="user">User</option>
              </select>
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as any)
                  setPage(1)
                }}
                className="border border-[#222222]/20 bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-[#1E5336]"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between text-[11px] text-[#6B756B]">
              <span>
                Active Admins: <strong className="text-[#1E5336]">{totalAdmins}</strong> (system always protects the last admin)
              </span>
              {loadingMembers && <span>Refreshing list...</span>}
            </div>

            <DataTable
              columns={memberColumns}
              rows={members}
              page={page}
              totalPages={Math.max(1, Math.ceil(totalMembers / 10))}
              onPageChange={setPage}
              emptyMessage="No users matched your search filters."
            />
          </div>
        )}

        {/* TAB 2: CREATOR APPLICATIONS */}
        {activeTab === 'applications' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-5">
              <div>
                <h2 className="font-serif text-xl text-[#1E5336]">Allow Creator Applications</h2>
                <p className="text-xs text-[#6B756B]">
                  When enabled, normal users can apply from the platform to become Verified Creators.
                </p>
              </div>
              <Button
                type="button"
                variant={allowApplications ? 'primary' : 'outline'}
                onClick={handleToggleApplications}
              >
                {allowApplications ? 'Enabled (Click to Pause)' : 'Disabled (Click to Enable)'}
              </Button>
            </div>

            <div className="space-y-3">
              {loadingApps ? (
                <p className="text-xs text-[#6B756B]">Loading applications...</p>
              ) : applications.length === 0 ? (
                <div className="border border-[#222222]/15 bg-[#FDFBF7] p-8 text-center text-xs text-[#6B756B]">
                  No creator applications submitted yet.
                </div>
              ) : (
                applications.map((app) => (
                  <div
                    key={app.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#1E5336]">{app.displayName}</span>
                        {app.username && <span className="text-xs font-mono text-[#6B756B]">@{app.username}</span>}
                        <Badge
                          variant={
                            app.status === 'approved'
                              ? 'success'
                              : app.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {app.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-[#222222]">{app.bio}</p>
                      {app.portfolioUrl && (
                        <p className="text-[11px] text-[#6B756B]">Portfolio: {app.portfolioUrl}</p>
                      )}
                    </div>
                    {app.status === 'pending' && (
                      <div className="flex gap-2 shrink-0">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => handleReviewApplication(app.id, 'approved')}
                        >
                          <CheckCircle2 size={13} /> Approve
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => handleReviewApplication(app.id, 'rejected')}
                        >
                          <XCircle size={13} /> Reject
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 3: AUDIT LOGS */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#222222]/15 bg-[#FDFBF7] p-4">
              <div className="flex items-center gap-2 text-xs font-bold text-[#1E5336]">
                <FileText size={15} />
                <span>Security &amp; Governance Audit Trail ({auditTotal})</span>
              </div>
              <select
                value={auditActionFilter}
                onChange={(e) => {
                  setAuditActionFilter(e.target.value)
                  setAuditPage(1)
                }}
                className="border border-[#222222]/20 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#1E5336]"
              >
                <option value="all">All Events</option>
                <option value="role_changed">role_changed</option>
                <option value="user_suspended">user_suspended</option>
                <option value="user_reactivated">user_reactivated</option>
                <option value="title_created">title_created</option>
                <option value="title_assigned">title_assigned</option>
                <option value="creator_app_approved">creator_app_approved</option>
                <option value="login_failed">login_failed</option>
              </select>
            </div>

            <DataTable
              columns={auditColumns}
              rows={auditLogs}
              page={auditPage}
              totalPages={Math.max(1, Math.ceil(auditTotal / 15))}
              onPageChange={setAuditPage}
              emptyMessage="No audit entries matched."
            />
          </div>
        )}

        {/* TAB 4: LEGACY ADMIN STAFF LOGINS */}
        {activeTab === 'staff' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between border border-[#222222]/15 bg-[#FDFBF7] p-4">
              <div>
                <h2 className="font-serif text-xl text-[#1E5336]">Operational Court Staff Accounts</h2>
                <p className="text-xs text-[#6B756B]">Legacy `/admin/login` operational staff accounts.</p>
              </div>
              <Button type="button" size="sm" onClick={() => setStaffModalOpen(true)}>
                <Plus size={14} /> Add Staff Login
              </Button>
            </div>
            <div className="border border-[#222222]/15 bg-white divide-y divide-[#222222]/10">
              {staffRows.map((s) => (
                <div key={s.id} className="flex items-center justify-between p-3 text-xs">
                  <div>
                    <p className="font-bold text-[#1E5336]">{s.username}</p>
                    <p className="text-[11px] text-[#6B756B]">
                      {s.name || 'Staff'} · Role: {s.role}
                    </p>
                  </div>
                  {s.username !== 'admin' && (
                    <Button type="button" size="sm" variant="danger" onClick={() => handleDeleteLegacyStaff(s)}>
                      <Trash2 size={12} /> Remove
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Role Confirmation Modal */}
      <Modal
        open={Boolean(roleModalUser)}
        onClose={() => setRoleModalUser(null)}
        title="Confirm Role Change"
        subtitle="Audit-Logged RBAC Update"
      >
        {roleModalUser && (
          <form onSubmit={handleConfirmRoleChange} className="space-y-4">
            <p className="text-xs text-[#6B756B]">
              Update role for <strong className="text-[#1E5336]">{roleModalUser.displayName || roleModalUser.email}</strong>.
              Existing tokens are invalidated immediately so changes take effect right away.
            </p>
            <select
              value={nextRole}
              onChange={(e) => setNextRole(e.target.value as any)}
              className="w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1E5336]"
            >
              <option value="user">user — Browse, book &amp; manage own profile</option>
              <option value="creator">creator — Creator Dashboard access</option>
              <option value="admin">admin — Full Admin Panel &amp; governance</option>
            </select>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRoleModalUser(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={savingRole}>
                Confirm Role Change
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Suspend / Reactivate Confirmation Modal */}
      <Modal
        open={Boolean(statusModalUser)}
        onClose={() => setStatusModalUser(null)}
        title={statusModalUser?.status === 'suspended' ? 'Reactivate Account' : 'Suspend Account'}
        subtitle="Account Safety Confirmation"
      >
        {statusModalUser && (
          <div className="space-y-4">
            <p className="text-xs text-[#6B756B]">
              {statusModalUser.status === 'suspended'
                ? `Restore login and booking access for ${statusModalUser.displayName || statusModalUser.email}?`
                : `Immediately revoke sessions and block login for ${statusModalUser.displayName || statusModalUser.email}?`}
            </p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setStatusModalUser(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                variant={statusModalUser.status === 'suspended' ? 'primary' : 'danger'}
                loading={savingStatus}
                onClick={handleConfirmStatusChange}
              >
                {statusModalUser.status === 'suspended' ? 'Confirm Reactivate' : 'Confirm Suspend'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Assign / Remove User Titles Modal */}
      <Modal
        open={Boolean(titleModalUser)}
        onClose={() => setTitleModalUser(null)}
        title="Manage User Titles"
        subtitle="Cosmetic Titles & Badges"
      >
        {titleModalUser && (
          <div className="space-y-4">
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">
                Owned Titles ({titleModalUser.titles.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {titleModalUser.titles.map((t) => (
                  <div key={t.id} className="inline-flex items-center gap-1">
                    <TitleBadge name={t.name} color={t.color} icon={t.icon} rarity={t.rarity} />
                    <button
                      type="button"
                      onClick={() => handleRemoveUserTitle(titleModalUser.id, t.id)}
                      className="text-[10px] text-rose-700 hover:underline cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleAssignTitle} className="space-y-3 border-t border-[#222222]/10 pt-3">
              <select
                value={selectedTitleId}
                onChange={(e) => setSelectedTitleId(e.target.value)}
                className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none"
              >
                {allTitles.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.icon ? `${t.icon} ` : ''}{t.name} ({t.rarity})
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={setAssignedActive}
                  onChange={(e) => setSetAssignedActive(e.target.checked)}
                />
                <span>Also set as active displayed title</span>
              </label>
              <Button type="submit" fullWidth size="sm" loading={savingTitle}>
                Assign Title
              </Button>
            </form>
          </div>
        )}
      </Modal>

      {/* Add Legacy Staff Modal */}
      <Modal
        open={staffModalOpen}
        onClose={() => setStaffModalOpen(false)}
        title="Add Operational Staff"
      >
        <form onSubmit={handleCreateLegacyStaff} className="space-y-3">
          <Input label="Username" required value={staffUsername} onChange={(e) => setStaffUsername(e.target.value)} />
          <Input label="Display Name" value={staffName} onChange={(e) => setStaffName(e.target.value)} />
          <Input
            label="Password"
            type="password"
            required
            value={staffPassword}
            onChange={(e) => setStaffPassword(e.target.value)}
          />
          <select
            value={staffRole}
            onChange={(e) => setStaffRole(e.target.value as any)}
            className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs"
          >
            <option value="pickleball_admin">Pickleball Super Admin</option>
            <option value="pickleball_staff">Pickleball Staff</option>
            <option value="super_admin">Global Super Admin</option>
          </select>
          <Button type="submit" fullWidth>Create Staff Account</Button>
        </form>
      </Modal>
    </div>
  )
}
