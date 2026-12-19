'use client'

import React from 'react'
import { Loader2 } from 'lucide-react'

export function Loader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-xs text-[#6B756B]" role="status">
      <Loader2 size={22} className="animate-spin text-[#1E5336]" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
