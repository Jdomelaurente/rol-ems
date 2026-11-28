'use client'

import React, { useState, useEffect } from 'react'
import Link from 'next/link'
import {
  Users,
  ShieldCheck,
  Plus,
  ArrowLeft,
  Key,
  UserCheck,
  Trash2,
  Edit2,
  Lock,
  Shield,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react'

export interface AdminUserRecord {
  id: number
  username: string
  role: 'super_admin' | 'pickleball_admin' | 'pickleball_staff'
  name: string | null
  createdAt: string
  updatedAt?: string
}

export default function AdminUsersManagementPage() {
  const [users, setUsers] = useState<AdminUserRecord[]>([])
  const [currentSessionUser, setCurrentSessionUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Add User Form State
  const [newUsername, setNewUsername] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newName, setNewName] = useState('')
  const [newRole, setNewRole] = useState<'pickleball_admin' | 'pickleball_staff' | 'super_admin'>('pickleball_admin')
  const [submitting, setSubmitting] = useState(false)

  const loadData = () => {
    setLoading(true)
    Promise.all([
      fetch('/api/admin/me').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/admin/users').then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([me, list]) => {
        if (me) setCurrentSessionUser(me)
        if (Array.isArray(list)) setUsers(list)
      })
      .catch((err) => {
        console.error('Failed to load user management data:', err)
      })
      .finally(() => {
        setLoading(false)
      })
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newUsername.trim() || !newPassword) return

    setSubmitting(true)
    setFeedback(null)

    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername.trim(),
          password: newPassword,
          role: newRole,
          name: newName.trim() || undefined,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to create account')
      }

      setFeedback({ type: 'success', message: `User "${data.username}" created successfully with role "${data.role}".` })
      setIsAddModalOpen(false)
      setNewUsername('')
      setNewPassword('')
      setNewName('')
      loadData()
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Error creating account' })
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteUser = async (u: AdminUserRecord) => {
    if (u.username === 'admin') {
      alert('The primary Super Admin account is protected and cannot be deleted.')
      return
    }

    if (confirm(`Are you sure you want to remove user "${u.username}" (${u.role})?`)) {
      try {
        const res = await fetch(`/api/admin/users?id=${u.id}`, { method: 'DELETE' })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to delete user')
        setFeedback({ type: 'success', message: `Account "${u.username}" has been removed.` })
        loadData()
      } catch (err: any) {
        setFeedback({ type: 'error', message: err.message || 'Could not delete user' })
      }
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      {/* Subheader */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline mb-2"
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Access Control & Security</p>
              <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">Admin & Staff Management</h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Configure Super Admin, Pickleball Super Admin, and operational court staff access.
              </p>
            </div>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="bg-[#1E5336] text-white px-5 py-3 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] transition flex items-center gap-2 shadow-sm rounded-sm"
            >
              <Plus size={16} /> Add Pickleball Admin / Staff
            </button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {feedback && (
          <div
            className={`mb-6 p-4 border rounded text-xs font-semibold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-rose-50 border-rose-300 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            {feedback.message}
          </div>
        )}

        {/* Info Box: Roles Explained */}
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <div className="flex items-center gap-2 text-[#E1A728] mb-1">
              <ShieldCheck size={18} />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E5336]">Global Super Admin</span>
            </div>
            <p className="text-xs text-[#6B756B] mt-1">
              Complete, unrestricted system control over Pickleball, Badminton, Cottage bookings, Site content, and user accounts.
            </p>
            <span className="inline-block mt-3 border border-[#E1A728]/40 bg-[#E1A728]/10 px-2 py-0.5 text-[9px] font-bold uppercase text-[#1E5336]">
              Full System Access
            </span>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <div className="flex items-center gap-2 text-[#1E5336] mb-1">
              <Shield size={18} />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E5336]">Pickleball Super Admin</span>
            </div>
            <p className="text-xs text-[#6B756B] mt-1">
              Dedicated full management authority across the entire Pickleball module: court scheduling, reservations, open play, paddles, tournaments, and analytics.
            </p>
            <span className="inline-block mt-3 border border-[#1E5336]/30 bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase text-[#1E5336]">
              Pickleball Module Master
            </span>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <div className="flex items-center gap-2 text-blue-700 mb-1">
              <UserCheck size={18} />
              <span className="text-[11px] font-bold uppercase tracking-wider text-blue-900">Pickleball Staff</span>
            </div>
            <p className="text-xs text-[#6B756B] mt-1">
              Court check-ins, paddle checkout and returns, live match score updates, and open play queue monitoring.
            </p>
            <span className="inline-block mt-3 border border-blue-300 bg-blue-50 px-2 py-0.5 text-[9px] font-bold uppercase text-blue-800">
              Operations & Check-in
            </span>
          </div>
        </div>

        {/* Users Table */}
        <div className="border border-[#222222]/15 bg-[#FDFBF7] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#222222]/10 flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[#1E5336]">Active Accounts & Roles</h2>
            <span className="text-[10px] uppercase tracking-[0.14em] font-bold text-[#6B756B]">
              {users.length} Registered Accounts
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[#6B756B] uppercase font-bold tracking-wider">
                <tr>
                  <th className="p-4">Username</th>
                  <th className="p-4">Display Name</th>
                  <th className="p-4">Role & Permissions</th>
                  <th className="p-4">Created Date</th>
                  <th className="p-4 text-center">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]/10">
                {users.map((u) => {
                  const isCurrent = currentSessionUser?.username === u.username
                  const isPrimaryAdmin = u.username === 'admin'

                  return (
                    <tr key={u.id} className="hover:bg-amber-50/20">
                      <td className="p-4 font-mono font-bold text-[#1E5336]">
                        {u.username}
                        {isCurrent && (
                          <span className="ml-2 bg-[#1E5336] text-white text-[9px] px-1.5 py-0.5 rounded font-sans uppercase">
                            You
                          </span>
                        )}
                        {isPrimaryAdmin && (
                          <span className="ml-2 bg-[#E1A728]/20 border border-[#E1A728]/50 text-[#1E5336] text-[9px] px-1.5 py-0.5 rounded font-sans uppercase font-bold">
                            Primary
                          </span>
                        )}
                      </td>
                      <td className="p-4 font-semibold text-[#222222]">
                        {u.name || (isPrimaryAdmin ? 'Super Admin' : 'Staff Member')}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded ${
                            u.role === 'super_admin'
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : u.role === 'pickleball_admin'
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'bg-blue-100 text-blue-900 border border-blue-300'
                          }`}
                        >
                          {u.role === 'super_admin'
                            ? '👑 Global Super Admin'
                            : u.role === 'pickleball_admin'
                            ? '🎾 Pickleball Super Admin'
                            : '⚡ Pickleball Staff'}
                        </span>
                      </td>
                      <td className="p-4 text-[#6B756B]">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'Initial'}
                      </td>
                      <td className="p-4 text-center">
                        {isPrimaryAdmin ? (
                          <span className="text-[10px] uppercase font-bold text-[#6B756B] italic">
                            Protected
                          </span>
                        ) : (
                          <button
                            onClick={() => handleDeleteUser(u)}
                            className="bg-red-100 hover:bg-red-200 text-red-700 p-1.5 rounded transition inline-flex items-center gap-1 text-[10px] font-bold"
                            title="Delete User"
                          >
                            <Trash2 size={13} /> Remove
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Add User Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md border border-[#222222]/20 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-4">
              <h3 className="font-serif text-2xl text-[#1E5336]">Add Staff / Admin Account</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="font-bold text-gray-500">✕</button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Username</label>
                <input
                  type="text"
                  placeholder="e.g. coach.mark or pb.admin"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none font-bold"
                  required
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Display Name / Title</label>
                <input
                  type="text"
                  placeholder="e.g. Coach Mark Rivera"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none"
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Password</label>
                <input
                  type="password"
                  placeholder="At least 6 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none font-mono"
                  required
                />
              </div>

              <div>
                <label className="block font-bold uppercase text-[#6B756B] mb-1">Assigned Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as any)}
                  className="w-full border border-[#222222]/20 p-2.5 bg-white text-[#222222] outline-none font-bold"
                >
                  <option value="pickleball_admin">Pickleball Super Admin (Full Pickleball Access)</option>
                  <option value="pickleball_staff">Pickleball Staff (Operations & Check-in)</option>
                  <option value="super_admin">Global Super Admin (All Complex Modules)</option>
                </select>
              </div>

              <div className="pt-4 border-t border-[#222222]/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="bg-[#1E5336] text-white px-5 py-2 font-bold uppercase tracking-wider hover:bg-[#153b26] disabled:opacity-60"
                >
                  {submitting ? 'Creating…' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

