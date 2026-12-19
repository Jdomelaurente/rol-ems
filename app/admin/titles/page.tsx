'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Award, Plus } from 'lucide-react'
import { Button } from '@/components/ui/ActionButton'
import { Input } from '@/components/ui/Input'
import { Toast } from '@/components/ui/Toast'
import { TitleBadge } from '@/components/ui/Badge'

interface TitleItem {
  id: string
  slug: string
  name: string
  color: string
  icon: string | null
  rarity: string
  builtIn: boolean
}

export default function AdminTitlesPage() {
  const [titles, setTitles] = useState<TitleItem[]>([])
  const [loading, setLoading] = useState(true)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [name, setName] = useState('')
  const [color, setColor] = useState('#1E5336')
  const [icon, setIcon] = useState('🏆')
  const [rarity, setRarity] = useState<'Common' | 'Rare' | 'Epic' | 'Legendary'>('Rare')
  const [creating, setCreating] = useState(false)

  const loadTitles = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/titles', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (res.ok && Array.isArray(data.titles)) {
        setTitles(data.titles)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadTitles()
  }, [loadTitles])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedback(null)
    setCreating(true)
    try {
      const res = await fetch('/api/admin/titles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, color, icon, rarity }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', text: data.error || 'Could not create title.' })
        return
      }
      setName('')
      setFeedback({ type: 'success', text: `Title "${data.title.name}" created cleanly.` })
      loadTitles()
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-7">
        <div className="mx-auto max-w-5xl space-y-2">
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline"
          >
            <ArrowLeft size={14} /> Back to Users &amp; RBAC
          </Link>
          <h1 className="font-serif text-3xl text-[#1E5336]">Custom Titles &amp; Badges</h1>
          <p className="text-xs text-[#6B756B]">
            Create cosmetic display badges for members. Titles never grant elevated RBAC permissions.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-6 py-8 space-y-8">
        {feedback && (
          <Toast variant={feedback.type} message={feedback.text} onDismiss={() => setFeedback(null)} />
        )}

        <form onSubmit={handleCreate} className="border border-[#222222]/15 bg-[#FDFBF7] p-6 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-serif text-xl text-[#1E5336]">Create Custom Title</h2>
            <div className="flex items-center gap-2 text-xs text-[#6B756B]">
              <span>Live Preview:</span>
              <TitleBadge name={name || 'Club Champion'} color={color} icon={icon} rarity={rarity} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <Input
                label="Title Name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dink Master"
              />
            </div>
            <Input
              label="Icon / Emoji"
              value={icon}
              onChange={(e) => setIcon(e.target.value)}
              placeholder="🏆"
            />
            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                Rarity
              </label>
              <select
                value={rarity}
                onChange={(e) => setRarity(e.target.value as any)}
                className="w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#1E5336]"
              >
                <option value="Common">Common</option>
                <option value="Rare">Rare</option>
                <option value="Epic">Epic</option>
                <option value="Legendary">Legendary</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <label className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]">
                Badge Color
              </label>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="h-9 w-14 border border-[#222222]/20 bg-white p-0.5 cursor-pointer"
              />
              <span className="font-mono text-xs text-[#6B756B]">{color}</span>
            </div>

            <Button type="submit" loading={creating}>
              <Plus size={14} /> Create Custom Title
            </Button>
          </div>
        </form>

        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-[#6B756B]">
            <Award size={14} className="text-[#E1A728]" />
            <span>All Platform Titles ({titles.length})</span>
          </div>

          {loading ? (
            <p className="text-xs text-[#6B756B]">Loading titles...</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {titles.map((t) => (
                <div key={t.id} className="border border-[#222222]/15 bg-[#FDFBF7] p-4 space-y-2">
                  <TitleBadge name={t.name} color={t.color} icon={t.icon} rarity={t.rarity} />
                  <p className="text-[11px] font-mono text-[#6B756B]">slug: {t.slug}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
                    {t.rarity} · {t.builtIn ? 'Built-in' : 'Custom'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

