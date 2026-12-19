'use client'

import React from 'react'
import { Loader2 } from 'lucide-react'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  fullWidth?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-bold uppercase tracking-[0.14em] transition focus-visible:outline-2 focus-visible:outline-[#1E5336] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer'

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-[#1E5336] text-[#FDFBF7] hover:bg-[#153b26] border border-[#1E5336]',
    secondary: 'bg-[#E1A728] text-[#1E5336] hover:bg-[#cf971f] border border-[#E1A728]',
    outline: 'bg-[#FDFBF7] text-[#1E5336] border border-[#1E5336]/40 hover:border-[#1E5336] hover:bg-[#1E5336]/5',
    ghost: 'bg-transparent text-[#6B756B] hover:text-[#1E5336] hover:bg-[#1E5336]/5 border border-transparent',
    danger: 'bg-rose-700 text-white hover:bg-rose-800 border border-rose-700',
  }

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-3 py-1.5 text-[10px]',
    md: 'px-4 py-2.5 text-xs',
    lg: 'px-6 py-3 text-xs',
  }

  return (
    <button
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...props}
    >
      {loading && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
      {children}
    </button>
  )
}
