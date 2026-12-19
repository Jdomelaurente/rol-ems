'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { NavbarAccountMenu } from '@/components/auth/NavbarAccountMenu'

const links = [
  { href: '/home', hash: '#top', label: 'Home' },
  { href: '/home#facilities', hash: '#facilities', label: 'Courts' },
  { href: '/events', hash: null, label: 'Events' },
  { href: '/home#poolhouse', hash: '#poolhouse', label: 'About Us' },
  { href: '/home#locations', hash: '#locations', label: 'Locations' },
  { href: '/home#footer', hash: '#footer', label: 'Contact' },
]

export default function Header() {
  const pathname = usePathname()
  const [menuOpen, setMenuOpen] = useState(false)
  const isHome = pathname === '/home' || pathname === '/'

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-[#222222]/10 bg-[#FDFBF7]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 lg:px-8">
        <Link
          href="/home"
          className="shrink-0 whitespace-nowrap font-serif text-xl tracking-[-0.05em] text-[#1E5336]"
        >
          ROL-EMS <span className="font-sans text-xs tracking-[0.2em] text-[#E1A728]">×</span> REBAR
        </Link>

        <nav className="hidden items-center gap-6 text-[10px] font-bold uppercase tracking-[0.15em] text-[#6B756B] lg:flex">
          {links.map((link) => {
            const targetHref = isHome && link.hash ? link.hash : link.href
            const active =
              link.href === '/events'
                ? pathname === '/events' || pathname.startsWith('/events/')
                : link.href === '/home' && isHome

            return (
              <Link
                key={link.href}
                href={targetHref}
                className={`group relative whitespace-nowrap py-1 transition ${
                  active ? 'text-[#1E5336]' : 'hover:text-[#1E5336]'
                }`}
              >
                {link.label}
                <span
                  className={`absolute inset-x-0 -bottom-0.5 h-px origin-left bg-[#1E5336] transition-transform duration-300 ease-out ${
                    active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </Link>
            )
          })}
        </nav>

        <div className="hidden shrink-0 items-center gap-3.5 lg:flex">
          <Link
            href={isHome ? '#facilities' : '/home#facilities'}
            className="whitespace-nowrap border-b border-[#1E5336] pb-1 text-[10px] font-bold uppercase tracking-[0.15em] text-[#1E5336] hover:opacity-80 transition"
          >
            Make a booking <ArrowUpRight size={13} className="ml-0.5 inline" />
          </Link>
          <span className="h-4 w-px bg-[#222222]/15" aria-hidden="true" />
          <NavbarAccountMenu />
        </div>

        <button
          type="button"
          aria-label="Toggle menu"
          onClick={() => setMenuOpen(!menuOpen)}
          className="p-1 text-[#1E5336] lg:hidden"
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {menuOpen && (
        <nav className="flex flex-col gap-4 border-t border-[#222222]/10 bg-[#FDFBF7] px-6 py-5 text-xs uppercase tracking-[0.14em] lg:hidden">
          {links.map((link) => {
            const targetHref = isHome && link.hash ? link.hash : link.href
            const active =
              link.href === '/events'
                ? pathname === '/events' || pathname.startsWith('/events/')
                : link.href === '/home' && isHome

            return (
              <Link
                key={link.href}
                href={targetHref}
                onClick={() => setMenuOpen(false)}
                className={active ? 'font-bold text-[#1E5336]' : 'text-[#6B756B] hover:text-[#1E5336]'}
              >
                {link.label}
              </Link>
            )
          })}
          <Link
            href={isHome ? '#facilities' : '/home#facilities'}
            onClick={() => setMenuOpen(false)}
            className="font-bold text-[#1E5336]"
          >
            Make a booking <ArrowUpRight size={13} className="ml-1 inline" />
          </Link>
          <div className="border-t border-[#222222]/10 pt-4">
            <NavbarAccountMenu onNavigate={() => setMenuOpen(false)} />
          </div>
        </nav>
      )}
    </header>
  )
}
