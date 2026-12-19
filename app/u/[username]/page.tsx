'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Mail, Phone, Lock, Calendar, Award, Edit3 } from 'lucide-react'
import Header from '@/components/Header'
import Footer from '@/components/Footer'
import { Avatar } from '@/components/ui/Avatar'
import { RoleBadge, TitleBadge } from '@/components/ui/Badge'
import { Loader } from '@/components/ui/Loader'

interface PublicProfileData {
  id: string
  username: string
  displayName: string
  avatarUrl: string | null
  coverBannerUrl: string | null
  bio: string | null
  role: string
  activeTitle: { id: string; name: string; color: string; icon: string | null; rarity: string } | null
  titles: { id: string; name: string; color: string; icon: string | null; rarity: string; builtIn: boolean }[]
  email: string | null
  phone: string | null
  createdAt: string
  isOwner: boolean
}

export default function PublicProfilePage() {
  const params = useParams<{ username: string }>()
  const username = params?.username ? decodeURIComponent(params.username) : ''

  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<PublicProfileData | null>(null)
  const [restrictedMsg, setRestrictedMsg] = useState<{ status: number; message: string } | null>(null)

  useEffect(() => {
    if (!username) return
    let active = true
    setLoading(true)
    fetch(`/api/users/${encodeURIComponent(username)}`, { cache: 'no-store' })
      .then((res) => res.json().then((data) => ({ status: res.status, ok: res.ok, data })))
      .then(({ status, ok, data }) => {
        if (!active) return
        if (!ok || !data.profile) {
          setRestrictedMsg({
            status,
            message: data.error || 'Profile not found.',
          })
          return
        }
        setProfile(data.profile)
      })
      .catch(() => {
        if (active) setRestrictedMsg({ status: 500, message: 'Failed to load profile.' })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [username])

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] flex flex-col">
      <Header />

      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-4xl">
          {loading ? (
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-12 flex justify-center">
              <Loader label="Loading public profile..." />
            </div>
          ) : restrictedMsg || !profile ? (
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#1E5336]/10 text-[#1E5336]">
                <Lock size={20} />
              </div>
              <h1 className="font-serif text-2xl font-bold text-[#1E5336]">
                {restrictedMsg?.status === 404 ? 'Member Not Found' : 'Profile Restricted'}
              </h1>
              <p className="text-sm text-[#6B756B]">{restrictedMsg?.message}</p>
              <div className="flex justify-center gap-3 pt-2">
                {restrictedMsg?.status === 401 && (
                  <Link
                    href={`/login?next=${encodeURIComponent(`/u/${username}`)}`}
                    className="bg-[#1E5336] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#FDFBF7]"
                  >
                    Log In to View
                  </Link>
                )}
                <Link
                  href="/home"
                  className="border border-[#1E5336]/30 px-5 py-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#1E5336]"
                >
                  Return Home
                </Link>
              </div>
            </div>
          ) : (
            <article className="border border-[#222222]/15 bg-[#FDFBF7] shadow-sm overflow-hidden">
              {/* Cover Banner */}
              <div className="h-36 sm:h-48 w-full bg-gradient-to-r from-[#1E5336] via-[#276844] to-[#E1A728]/80 relative">
                {profile.coverBannerUrl && (
                  <img
                    src={profile.coverBannerUrl}
                    alt={`${profile.displayName} banner`}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>

              <div className="px-6 sm:px-8 pb-8">
                {/* Avatar + Header Actions */}
                <div className="-mt-12 flex flex-wrap items-end justify-between gap-4 relative z-10">
                  <div className="rounded-full bg-[#FDFBF7] p-1 shadow">
                    <Avatar src={profile.avatarUrl} name={profile.displayName} size="xl" />
                  </div>

                  {profile.isOwner && (
                    <Link
                      href="/profile/settings"
                      className="inline-flex items-center gap-1.5 border border-[#1E5336]/30 bg-white px-4 py-2 text-xs font-bold uppercase tracking-[0.14em] text-[#1E5336] hover:bg-[#1E5336]/5 transition"
                    >
                      <Edit3 size={13} />
                      <span>Edit Profile</span>
                    </Link>
                  )}
                </div>

                {/* Name, Username, Role & Active Title */}
                <div className="mt-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1E5336]">
                      {profile.displayName}
                    </h1>
                    {profile.activeTitle && (
                      <TitleBadge
                        name={profile.activeTitle.name}
                        color={profile.activeTitle.color}
                        icon={profile.activeTitle.icon}
                        rarity={profile.activeTitle.rarity}
                      />
                    )}
                    <RoleBadge role={profile.role} />
                  </div>
                  <p className="text-xs font-mono text-[#6B756B]">@{profile.username}</p>
                </div>

                {/* Bio */}
                <p className="mt-4 text-sm leading-relaxed text-[#222222]/90">
                  {profile.bio || 'ROL-EMS Resort & Sports Center member.'}
                </p>

                {/* Meta & Opt-in Contact Info */}
                <div className="mt-6 flex flex-wrap gap-5 border-t border-[#222222]/10 pt-5 text-xs text-[#6B756B]">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar size={14} className="text-[#1E5336]" />
                    Joined {new Date(profile.createdAt).toLocaleDateString()}
                  </span>
                  {profile.email && (
                    <span className="inline-flex items-center gap-1.5">
                      <Mail size={14} className="text-[#1E5336]" />
                      {profile.email}
                    </span>
                  )}
                  {profile.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone size={14} className="text-[#1E5336]" />
                      {profile.phone}
                    </span>
                  )}
                </div>

                {/* Owned Titles Showcase */}
                {profile.titles.length > 0 && (
                  <div className="mt-6 border-t border-[#222222]/10 pt-5 space-y-2.5">
                    <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#6B756B]">
                      <Award size={13} className="text-[#E1A728]" />
                      <span>Earned Titles &amp; Badges</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {profile.titles.map((t) => (
                        <TitleBadge
                          key={t.id}
                          name={t.name}
                          color={t.color}
                          icon={t.icon}
                          rarity={t.rarity}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </article>
          )}
        </div>
      </main>

      <Footer />
    </div>
  )
}
