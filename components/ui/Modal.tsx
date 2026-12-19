'use client'

import React, { useEffect } from 'react'
import { X } from 'lucide-react'

export interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: React.ReactNode
  maxWidthClass?: string
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-md',
}: ModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-md p-4 overflow-y-auto animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`relative w-full ${maxWidthClass} overflow-hidden rounded-2xl border border-white/50 bg-[#FDFBF7]/80 backdrop-blur-xl p-6 shadow-[0_24px_80px_rgba(0,0,0,0.3)] ring-1 ring-[#1E5336]/15 text-[#222222]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#1E5336] via-[#E1A728] to-[#1E5336]" />
        <div className="flex items-start justify-between border-b border-[#222222]/10 pb-3.5">
          <div>
            {subtitle && (
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E1A728]">
                {subtitle}
              </p>
            )}
            <h2 className="font-serif text-2xl text-[#1E5336]">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#222222]/15 bg-white/70 text-[#222222] hover:bg-[#1E5336] hover:text-white transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  )
}
