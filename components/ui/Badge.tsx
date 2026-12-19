'use client'

import React from 'react'
import { ShieldCheck, Sparkles, User as UserIcon } from 'lucide-react'
import { THEME_TOKENS } from '@/lib/theme'

export interface BadgeProps {
  children: React.ReactNode
  variant?: 'default' | 'admin' | 'creator' | 'user' | 'success' | 'warning' | 'danger'
  className?: string
}

export function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'border-[#222222]/20 bg-[#F3F0EC] text-[#222222]',
    admin: 'border-[#E1A728]/60 bg-[#E1A728]/15 text-[#8F6408]',
    creator: 'border-sky-600/35 bg-sky-50 text-sky-800',
    user: 'border-[#1E5336]/25 bg-[#1E5336]/10 text-[#1E5336]',
    success: 'border-emerald-300 bg-emerald-50 text-emerald-800',
    warning: 'border-amber-300 bg-amber-50 text-amber-800',
    danger: 'border-rose-300 bg-rose-50 text-rose-800',
  }

  return (
    <span
      className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  )
}

export function RoleBadge({ role }: { role: 'admin' | 'creator' | 'user' | string }) {
  if (role === 'admin') {
    return (
      <Badge variant="admin">
        <ShieldCheck size={11} aria-hidden="true" />
        Admin
      </Badge>
    )
  }
  if (role === 'creator') {
    return (
      <Badge variant="creator">
        <Sparkles size={11} aria-hidden="true" />
        Creator
      </Badge>
    )
  }
  return (
    <Badge variant="user">
      <UserIcon size={11} aria-hidden="true" />
      Member
    </Badge>
  )
}

export function TitleBadge({
  name,
  color,
  icon,
  rarity = 'Common',
}: {
  name: string
  color?: string
  icon?: string | null
  rarity?: string
}) {
  const r =
    (THEME_TOKENS.rarityStyles as Record<string, { border: string; bg: string; text: string }>)[rarity] ||
    THEME_TOKENS.rarityStyles.Common

  return (
    <span
      title={`${name} (${rarity} Title)`}
      style={color ? { borderColor: `${color}55`, color } : undefined}
      className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] ${r.border} ${r.bg} ${r.text}`}
    >
      {icon && <span aria-hidden="true">{icon}</span>}
      <span>{name}</span>
    </span>
  )
}

export function UserIdentityBadge({
  displayName,
  role,
  activeTitle,
}: {
  displayName: string
  role?: 'admin' | 'creator' | 'user' | string
  activeTitle?: { name: string; color?: string; icon?: string | null; rarity?: string } | null
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="font-bold text-[#1E5336]">{displayName}</span>
      {activeTitle && (
        <TitleBadge
          name={activeTitle.name}
          color={activeTitle.color}
          icon={activeTitle.icon}
          rarity={activeTitle.rarity}
        />
      )}
      {role && <RoleBadge role={role} />}
    </span>
  )
}
