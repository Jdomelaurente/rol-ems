import { getLocalStateDocument, setLocalStateDocument } from '@/lib/local-store'

const CREATOR_LISTINGS_KEY = '__creator_listings_store__'

export type CreatorListingRecord = {
  id: string
  ownerId: string
  ownerName: string
  title: string
  category: 'Clinic / Coaching' | 'Open Play Session' | 'Tournament' | 'Resort Package'
  scheduleDate: string
  pricePhp: number
  capacity: number
  status: 'Draft' | 'Published'
  description: string
  createdAt: string
  updatedAt: string
}

function getListingsStore(): CreatorListingRecord[] {
  const doc = getLocalStateDocument(CREATOR_LISTINGS_KEY)
  return Array.isArray(doc?.listings) ? doc.listings : []
}

function saveListingsStore(listings: CreatorListingRecord[]): void {
  setLocalStateDocument(CREATOR_LISTINGS_KEY, { listings })
}

export function listCreatorListings(ownerId?: string): CreatorListingRecord[] {
  const all = getListingsStore()
  const filtered = ownerId ? all.filter((l) => l.ownerId === ownerId) : all
  return filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function createCreatorListing(input: {
  ownerId: string
  ownerName: string
  title: string
  category: CreatorListingRecord['category']
  scheduleDate: string
  pricePhp: number
  capacity: number
  status?: 'Draft' | 'Published'
  description?: string
}): CreatorListingRecord {
  const now = new Date().toISOString()
  const item: CreatorListingRecord = {
    id: `lst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ownerId: input.ownerId,
    ownerName: input.ownerName,
    title: input.title.trim(),
    category: input.category,
    scheduleDate: input.scheduleDate.trim(),
    pricePhp: Math.max(0, Number(input.pricePhp) || 0),
    capacity: Math.max(1, Number(input.capacity) || 1),
    status: input.status === 'Draft' ? 'Draft' : 'Published',
    description: (input.description || '').trim(),
    createdAt: now,
    updatedAt: now,
  }
  const all = getListingsStore()
  saveListingsStore([item, ...all])
  return item
}

export function updateCreatorListing(params: {
  listingId: string
  actorId: string
  isAdmin: boolean
  updates: Partial<
    Pick<
      CreatorListingRecord,
      'title' | 'category' | 'scheduleDate' | 'pricePhp' | 'capacity' | 'status' | 'description'
    >
  >
}): { ok: boolean; error?: string; listing?: CreatorListingRecord } {
  const all = getListingsStore()
  const idx = all.findIndex((l) => l.id === params.listingId)
  if (idx === -1) return { ok: false, error: 'Listing not found.' }
  if (!params.isAdmin && all[idx].ownerId !== params.actorId) {
    return { ok: false, error: 'Forbidden: you can only modify your own listings.' }
  }

  const next: CreatorListingRecord = {
    ...all[idx],
    ...(params.updates.title !== undefined ? { title: params.updates.title.trim() } : {}),
    ...(params.updates.category !== undefined ? { category: params.updates.category } : {}),
    ...(params.updates.scheduleDate !== undefined ? { scheduleDate: params.updates.scheduleDate.trim() } : {}),
    ...(params.updates.pricePhp !== undefined ? { pricePhp: Math.max(0, Number(params.updates.pricePhp) || 0) } : {}),
    ...(params.updates.capacity !== undefined ? { capacity: Math.max(1, Number(params.updates.capacity) || 1) } : {}),
    ...(params.updates.status !== undefined ? { status: params.updates.status } : {}),
    ...(params.updates.description !== undefined ? { description: params.updates.description.trim() } : {}),
    updatedAt: new Date().toISOString(),
  }
  all[idx] = next
  saveListingsStore(all)
  return { ok: true, listing: next }
}

export function deleteCreatorListing(params: {
  listingId: string
  actorId: string
  isAdmin: boolean
}): { ok: boolean; error?: string } {
  const all = getListingsStore()
  const target = all.find((l) => l.id === params.listingId)
  if (!target) return { ok: false, error: 'Listing not found.' }
  if (!params.isAdmin && target.ownerId !== params.actorId) {
    return { ok: false, error: 'Forbidden: you can only delete your own listings.' }
  }
  saveListingsStore(all.filter((l) => l.id !== params.listingId))
  return { ok: true }
}

