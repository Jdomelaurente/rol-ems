'use client'

import React from 'react'
import Header from '@/components/Header'
import Footer from '@/components/Footer'

export function AuthPageShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="relative min-h-screen bg-gradient-to-br from-[#F3F0EC] via-[#E8ECE6] to-[#EFE8DA] text-[#222222] flex flex-col">
      <Header />
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-4 sm:px-6 pt-28 pb-16">
        <div className="relative overflow-hidden rounded-2xl border border-white/60 bg-[#FDFBF7]/80 backdrop-blur-xl p-6 sm:p-8 shadow-[0_24px_70px_rgba(30,83,54,0.12)] ring-1 ring-[#1E5336]/10">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#1E5336] via-[#E1A728] to-[#1E5336]" />
          <div className="border-b border-[#222222]/10 pb-5 mb-6">
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#E1A728]">
              {eyebrow}
            </p>
            <h1 className="mt-1.5 font-serif text-3xl text-[#1E5336]">{title}</h1>
            <p className="mt-1.5 text-xs leading-5 text-[#6B756B]">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
      <Footer />
    </div>
  )
}
