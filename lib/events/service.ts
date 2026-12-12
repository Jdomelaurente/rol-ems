import fs from 'node:fs'
import path from 'node:path'
import { prisma } from '@/lib/prisma'

export type EventType = 'Event' | 'Tournament'
export type EventStatus = 'Draft' | 'Published'
export type EventTimelineOverride = 'auto' | 'upcoming' | 'past'
export type EventTimelineBadge = 'Upcoming' | 'Today' | 'Completed'
export type EventMediaType = 'photo' | 'video_file' | 'video_link'

export type EventMediaInput = {
  id?: string
  mediaType: EventMediaType
  url: string
  caption?: string
  sortOrder?: number
}

export type EventMediaItem = {
  id: string
  eventId: string
  mediaType: EventMediaType
  url: string
  caption?: string
  sortOrder: number
  createdAt?: string
}

export type EventRecord = {
  id: string
  title: string
  type: EventType
  date: string
  endDate?: string
  time?: string
  location?: string
  description: string
  coverImageUrl: string
  status: EventStatus
  timelineOverride: EventTimelineOverride
  timelineCategory: 'upcoming' | 'past'
  badge: EventTimelineBadge
  media: EventMediaItem[]
  createdAt: string
  updatedAt: string
}

const EVENTS_STORE_KEY = 'events_store'

export function sanitizeEventText(input: unknown, maxLen = 500): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/<[^>]*>/g, '')
    .replace(/javascript:/gi, '')
    .replace(/\bon\w+\s*=/gi, '')
    .trim()
    .slice(0, maxLen)
}

export function sanitizeEventUrl(input: unknown): string {
  if (typeof input !== 'string') return ''
  const trimmed = input.trim()
  if (!trimmed) return ''
  if (trimmed.startsWith('/uploads/')) return trimmed
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return ''
}

export function getManilaTodayYmd(): string {
  const manilaMs = Date.now() + 8 * 60 * 60 * 1000
  return new Date(manilaMs).toISOString().slice(0, 10)
}

export function computeEventTimeline(
  date: string,
  endDate?: string | null,
  override: EventTimelineOverride = 'auto'
): { timelineCategory: 'upcoming' | 'past'; badge: EventTimelineBadge } {
  const today = getManilaTodayYmd()
  const start = (date || '').slice(0, 10)
  const end = (endDate || date || '').slice(0, 10)

  if (override === 'upcoming') {
    return {
      timelineCategory: 'upcoming',
      badge: start <= today && today <= end ? 'Today' : 'Upcoming',
    }
  }
  if (override === 'past') {
    return {
      timelineCategory: 'past',
      badge: 'Completed',
    }
  }

  if (start <= today && today <= end) {
    return { timelineCategory: 'upcoming', badge: 'Today' }
  }
  if (start > today) {
    return { timelineCategory: 'upcoming', badge: 'Upcoming' }
  }
  return { timelineCategory: 'past', badge: 'Completed' }
}

function hydrateEvent(raw: any): EventRecord {
  const override: EventTimelineOverride =
    raw.timelineOverride === 'upcoming' || raw.timelineOverride === 'past'
      ? raw.timelineOverride
      : 'auto'
  const { timelineCategory, badge } = computeEventTimeline(raw.date, raw.endDate, override)
  const mediaList: EventMediaItem[] = Array.isArray(raw.media)
    ? [...raw.media]
        .map((m: any, idx: number) => ({
          id: String(m.id || `evm-${idx}`),
          eventId: String(raw.id),
          mediaType: (['photo', 'video_file', 'video_link'].includes(m.mediaType)
            ? m.mediaType
            : 'photo') as EventMediaType,
          url: String(m.url || ''),
          caption: m.caption ? String(m.caption) : undefined,
          sortOrder: Number.isFinite(Number(m.sortOrder)) ? Number(m.sortOrder) : idx,
          createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : undefined,
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder)
    : []

  return {
    id: String(raw.id),
    title: String(raw.title || ''),
    type: raw.type === 'Tournament' ? 'Tournament' : 'Event',
    date: String(raw.date || ''),
    endDate: raw.endDate ? String(raw.endDate) : undefined,
    time: raw.time ? String(raw.time) : undefined,
    location: raw.location ? String(raw.location) : undefined,
    description: String(raw.description || ''),
    coverImageUrl: String(raw.coverImageUrl || ''),
    status: raw.status === 'Published' ? 'Published' : 'Draft',
    timelineOverride: override,
    timelineCategory,
    badge,
    media: mediaList,
    createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : new Date().toISOString(),
  }
}

async function readFallbackEvents(): Promise<EventRecord[]> {
  try {
    const row = await prisma.pickleballState.findUnique({ where: { key: EVENTS_STORE_KEY } })
    const list = (row?.data as any)?.events
    return Array.isArray(list) ? list.map(hydrateEvent) : []
  } catch {
    return []
  }
}

async function writeFallbackEvents(events: EventRecord[]): Promise<void> {
  await prisma.pickleballState.upsert({
    where: { key: EVENTS_STORE_KEY },
    update: { data: { events, updatedAt: new Date().toISOString() } as any },
    create: { key: EVENTS_STORE_KEY, data: { events, updatedAt: new Date().toISOString() } as any },
  })
}

async function isRelationalEventReady(): Promise<boolean> {
  try {
    const rows = await (prisma as any).event?.findMany?.({ take: 1 })
    return Array.isArray(rows)
  } catch {
    return false
  }
}

export async function listEvents(options?: { includeDrafts?: boolean }): Promise<EventRecord[]> {
  const includeDrafts = Boolean(options?.includeDrafts)

  if (await isRelationalEventReady()) {
    try {
      const rows = await prisma.event.findMany({
        where: includeDrafts ? undefined : { status: 'Published' },
        include: { media: { orderBy: { sortOrder: 'asc' } } },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      })
      const hydrated = rows.map(hydrateEvent)
      if (hydrated.length > 0) return hydrated
    } catch (err) {
      console.warn('Relational event list fallback notice:', err)
    }
  }

  const fallback = await readFallbackEvents()
  return fallback
    .filter((e) => includeDrafts || e.status === 'Published')
    .sort((a, b) => b.date.localeCompare(a.date))
}

export async function getEventById(
  id: string,
  options?: { includeDrafts?: boolean }
): Promise<EventRecord | null> {
  const cleanId = sanitizeEventText(id, 80)
  if (!cleanId) return null
  const includeDrafts = Boolean(options?.includeDrafts)

  if (await isRelationalEventReady()) {
    try {
      const row = await prisma.event.findUnique({
        where: { id: cleanId },
        include: { media: { orderBy: { sortOrder: 'asc' } } },
      })
      if (row) {
        if (!includeDrafts && row.status !== 'Published') return null
        return hydrateEvent(row)
      }
    } catch (err) {
      console.warn('Relational getEventById fallback notice:', err)
    }
  }

  const fallback = await readFallbackEvents()
  const found = fallback.find((e) => e.id === cleanId)
  if (!found) return null
  if (!includeDrafts && found.status !== 'Published') return null
  return found
}

function normalizeAndValidateMedia(rawMedia: unknown, eventId: string): EventMediaItem[] {
  if (!Array.isArray(rawMedia)) return []
  const cleaned: EventMediaItem[] = []
  rawMedia.forEach((m: any, idx: number) => {
    const mediaType: EventMediaType =
      m?.mediaType === 'video_file' || m?.mediaType === 'video_link' ? m.mediaType : 'photo'
    const url = sanitizeEventUrl(m?.url)
    if (!url) return
    cleaned.push({
      id: sanitizeEventText(m?.id, 80) || `evm-${Date.now().toString(36)}-${idx}`,
      eventId,
      mediaType,
      url,
      caption: sanitizeEventText(m?.caption, 240) || undefined,
      sortOrder: idx,
    })
  })
  return cleaned
}

function validateEventPayload(input: Record<string, unknown>, isPartial = false): {
  error?: string
  title?: string
  type?: EventType
  date?: string
  endDate?: string
  time?: string
  location?: string
  description?: string
  coverImageUrl?: string
  status?: EventStatus
  timelineOverride?: EventTimelineOverride
} {
  const result: any = {}

  if (!isPartial || input.title !== undefined) {
    const title = sanitizeEventText(input.title, 200)
    if (!title) return { error: 'Event title is required.' }
    result.title = title
  }

  if (!isPartial || input.type !== undefined) {
    result.type = input.type === 'Tournament' ? 'Tournament' : 'Event'
  }

  if (!isPartial || input.date !== undefined) {
    const date = sanitizeEventText(input.date, 20)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { error: 'Valid event date (YYYY-MM-DD) is required.' }
    }
    result.date = date
  }

  if (input.endDate !== undefined) {
    const endDate = sanitizeEventText(input.endDate, 20)
    if (endDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        return { error: 'End date must be a valid date (YYYY-MM-DD).' }
      }
      if (result.date && endDate < result.date) {
        return { error: 'End date cannot be earlier than the start date.' }
      }
      result.endDate = endDate
    } else {
      result.endDate = undefined
    }
  }

  if (input.time !== undefined) {
    result.time = sanitizeEventText(input.time, 60) || undefined
  }

  if (input.location !== undefined) {
    result.location = sanitizeEventText(input.location, 200) || undefined
  }

  if (!isPartial || input.description !== undefined) {
    result.description = sanitizeEventText(input.description, 4000) || ''
  }

  if (!isPartial || input.coverImageUrl !== undefined) {
    const cover = sanitizeEventUrl(input.coverImageUrl)
    if (!cover) return { error: 'A cover image is required.' }
    result.coverImageUrl = cover
  }

  if (!isPartial || input.status !== undefined) {
    result.status = input.status === 'Published' ? 'Published' : 'Draft'
  }

  if (!isPartial || input.timelineOverride !== undefined) {
    const ov = String(input.timelineOverride || 'auto')
    result.timelineOverride = ov === 'upcoming' || ov === 'past' ? ov : 'auto'
  }

  return result
}

async function deleteUploadedEventFiles(urls: string[]): Promise<void> {
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)))
  if (uniqueUrls.length === 0) return

  const eventsDir = path.resolve(process.cwd(), 'public', 'uploads', 'events')
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  for (const url of uniqueUrls) {
    if (url.startsWith('/uploads/events/')) {
      const filename = path.basename(url)
      const target = path.resolve(eventsDir, filename)
      if (target.startsWith(eventsDir) && fs.existsSync(target)) {
        try {
          fs.unlinkSync(target)
        } catch (err) {
          console.warn('Local file cleanup warning:', err)
        }
      }
    } else if (
      supabaseUrl &&
      serviceKey &&
      !supabaseUrl.includes('[YOUR-PROJECT]') &&
      url.includes('/storage/v1/object/public/event-media/')
    ) {
      const objectName = url.split('/storage/v1/object/public/event-media/')[1]
      if (objectName) {
        await fetch(`${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/event-media/${objectName}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
          },
        }).catch(() => {})
      }
    }
  }
}

export async function createEvent(input: Record<string, unknown>): Promise<{
  success: boolean
  event?: EventRecord
  error?: string
}> {
  const validated = validateEventPayload(input, false)
  if (validated.error) {
    return { success: false, error: validated.error }
  }

  const id = `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  const media = normalizeAndValidateMedia(input.media, id)
  const now = new Date().toISOString()

  const record = hydrateEvent({
    id,
    ...validated,
    media,
    createdAt: now,
    updatedAt: now,
  })

  if (await isRelationalEventReady()) {
    try {
      await prisma.event.create({
        data: {
          id: record.id,
          title: record.title,
          type: record.type,
          date: record.date,
          endDate: record.endDate || null,
          time: record.time || null,
          location: record.location || null,
          description: record.description,
          coverImageUrl: record.coverImageUrl,
          status: record.status,
          timelineOverride: record.timelineOverride,
          media: {
            create: record.media.map((m) => ({
              id: m.id,
              mediaType: m.mediaType,
              url: m.url,
              caption: m.caption || null,
              sortOrder: m.sortOrder,
            })),
          },
        },
      })
    } catch (err) {
      console.warn('Relational createEvent fallback notice:', err)
    }
  }

  const existing = await readFallbackEvents()
  await writeFallbackEvents([record, ...existing.filter((e) => e.id !== record.id)])

  return { success: true, event: record }
}

export async function updateEvent(
  id: string,
  input: Record<string, unknown>
): Promise<{ success: boolean; event?: EventRecord; error?: string }> {
  const cleanId = sanitizeEventText(id, 80)
  if (!cleanId) return { success: false, error: 'Event ID is required.' }

  const existingEvent = await getEventById(cleanId, { includeDrafts: true })
  if (!existingEvent) {
    return { success: false, error: 'Event not found.' }
  }

  const validated = validateEventPayload(input, true)
  if (validated.error) {
    return { success: false, error: validated.error }
  }

  const nextDate = validated.date ?? existingEvent.date
  const nextEnd = validated.endDate !== undefined ? validated.endDate : existingEvent.endDate
  if (nextEnd && nextEnd < nextDate) {
    return { success: false, error: 'End date cannot be earlier than the start date.' }
  }

  const nextMedia =
    input.media !== undefined
      ? normalizeAndValidateMedia(input.media, cleanId)
      : existingEvent.media

  const updatedRecord = hydrateEvent({
    ...existingEvent,
    ...validated,
    media: nextMedia,
    updatedAt: new Date().toISOString(),
  })

  // Detect uploaded files removed during this edit so unused disk/storage files are cleaned up
  const previousUrls = [existingEvent.coverImageUrl, ...existingEvent.media.map((m) => m.url)]
  const activeUrls = new Set([updatedRecord.coverImageUrl, ...updatedRecord.media.map((m) => m.url)])
  const orphanedUrls = previousUrls.filter((u) => u && !activeUrls.has(u))

  if (await isRelationalEventReady()) {
    try {
      await prisma.event.update({
        where: { id: cleanId },
        data: {
          title: updatedRecord.title,
          type: updatedRecord.type,
          date: updatedRecord.date,
          endDate: updatedRecord.endDate || null,
          time: updatedRecord.time || null,
          location: updatedRecord.location || null,
          description: updatedRecord.description,
          coverImageUrl: updatedRecord.coverImageUrl,
          status: updatedRecord.status,
          timelineOverride: updatedRecord.timelineOverride,
        },
      })

      if (input.media !== undefined) {
        await prisma.eventMedia.deleteMany({ where: { eventId: cleanId } })
        if (updatedRecord.media.length > 0) {
          await prisma.eventMedia.createMany({
            data: updatedRecord.media.map((m) => ({
              id: m.id,
              eventId: cleanId,
              mediaType: m.mediaType,
              url: m.url,
              caption: m.caption || null,
              sortOrder: m.sortOrder,
            })),
          })
        }
      }
    } catch (err) {
      console.warn('Relational updateEvent fallback notice:', err)
    }
  }

  const list = await readFallbackEvents()
  const existsInList = list.some((e) => e.id === cleanId)
  const nextList = existsInList
    ? list.map((e) => (e.id === cleanId ? updatedRecord : e))
    : [updatedRecord, ...list]
  await writeFallbackEvents(nextList)

  await deleteUploadedEventFiles(orphanedUrls)

  return { success: true, event: updatedRecord }
}

export async function deleteEvent(id: string): Promise<{ success: boolean; error?: string }> {
  const cleanId = sanitizeEventText(id, 80)
  if (!cleanId) return { success: false, error: 'Event ID is required.' }

  const existing = await getEventById(cleanId, { includeDrafts: true })
  if (!existing) {
    return { success: false, error: 'Event not found.' }
  }

  const filesToDelete = [existing.coverImageUrl, ...existing.media.map((m) => m.url)]

  if (await isRelationalEventReady()) {
    try {
      await prisma.event.delete({ where: { id: cleanId } }).catch(() => {})
    } catch (err) {
      console.warn('Relational deleteEvent fallback notice:', err)
    }
  }

  const list = await readFallbackEvents()
  await writeFallbackEvents(list.filter((e) => e.id !== cleanId))

  await deleteUploadedEventFiles(filesToDelete)

  return { success: true }
}
