'use client'

import React from 'react'

export interface TabOption {
  id: string
  label: string
  icon?: React.ReactNode
}

export function Tabs({
  tabs,
  activeTab,
  onChange,
}: {
  tabs: TabOption[]
  activeTab: string
  onChange: (id: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-1.5 border-b border-[#222222]/15 pb-3" role="tablist">
      {tabs.map((tab) => {
        const selected = tab.id === activeTab
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(tab.id)}
            className={`inline-flex items-center gap-1.5 border px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition cursor-pointer ${
              selected
                ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                : 'border-[#222222]/15 bg-white text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        )
      })}
    </div>
  )
}
