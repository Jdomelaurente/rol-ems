'use client'

import React from 'react'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'

export interface AlertBannerProps {
  variant: 'success' | 'error' | 'info'
  message: string
  onDismiss?: () => void
}

export function Toast({ variant, message, onDismiss }: AlertBannerProps) {
  const styles =
    variant === 'success'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
      : variant === 'error'
      ? 'border-rose-300 bg-rose-50 text-rose-900'
      : 'border-[#1E5336]/25 bg-[#F3F0EC] text-[#1E5336]'

  const Icon =
    variant === 'success' ? CheckCircle2 : variant === 'error' ? AlertTriangle : Info

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-2 border p-3.5 text-xs font-medium ${styles}`}
    >
      <div className="flex items-start gap-2">
        <Icon size={15} className="mt-0.5 shrink-0" />
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="opacity-60 hover:opacity-100"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
