'use client'

import React from 'react'

export function Avatar({
  src,
  name,
  size = 'md',
}: {
  src?: string | null
  name?: string | null
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const sizes = {
    sm: 'h-7 w-7 text-[10px]',
    md: 'h-9 w-9 text-xs',
    lg: 'h-14 w-14 text-base',
    xl: 'h-20 w-20 text-xl',
  }

  const initials = (name || 'U')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')

  if (src) {
    return (
      <img
        src={src}
        alt={name || 'User avatar'}
        className={`${sizes[size]} rounded-full object-cover border border-[#1E5336]/25 shrink-0`}
      />
    )
  }

  return (
    <div
      aria-label={name || 'User avatar'}
      className={`${sizes[size]} flex items-center justify-center rounded-full border border-[#1E5336]/25 bg-[#1E5336] font-bold text-[#FDFBF7] shrink-0`}
    >
      {initials || 'U'}
    </div>
  )
}
