/**
 * Booking archive-to-PC + 5-month storage sweep.
 *
 * Two related jobs:
 *
 * 1. When an admin archives a booking, a copy is saved on this PC:
 *    - one row appended to `bookings-archive.csv` (the source of truth),
 *    - a real `bookings-archive.xlsx` workbook regenerated from that CSV
 *      (opens directly in Microsoft Excel / LibreOffice),
 *    - receipt / valid-ID photos downloaded into a `photos/` subfolder.
 *    The booking itself stays in the database (Archived tab, restorable).
 *    Restoring a booking mirrors this: its row and saved photos are
 *    removed from the PC archive again.
 *
 * 2. Bookings whose booking date is more than 5 months past are swept:
 *    exported exactly as above, verified on disk, and only then deleted
 *    from Supabase (database row + storage photo) to save storage.
 *
 * Safety: the sweep only ever runs where files can actually reach the PC.
 * It is enabled when BOOKING_ARCHIVE_DIR is set, or outside production
 * (local `next dev` on this machine). On Vercel/production without the env
 * var it is a no-op that only reports how many bookings are eligible, so a
 * production deploy can never delete bookings into an ephemeral filesystem.
 *
 * Exports land in `.local-db/booking-exports/` by default (gitignored —
 * they contain personal data and ID photos).
 */

import fs from 'node:fs'
import path from 'node:path'
import { prisma } from '@/lib/prisma'

export type BookingRecord = {
  id: number
  reference: string
  facility: string
  itemName: string
  date: string
  time: string
  nights: number | null
  hours: number | null
  guests: number
  name: string | null
  contact: string | null
  email: string | null
  validIdUrl: string | null
  paymentReceiptUrl: string | null
  amount: number
  payment: string
  status: string
  paymentStatus: string
  paidMethod: string | null
  paymentReference: string | null
  paidAt: Date | null
  archivedAt: Date | null
  createdAt: Date
  updatedAt: Date
}

export type BookingExportResult = {
  exported: number
  photosSaved: number
  failedReferences: string[]
  errors: string[]
  csvPath: string
  xlsxPath: string
  dir: string
}

export type ArchiveSweepResult = {
  dryRun: boolean
  enabled: boolean
  cutoff: string
  eligible: number
  exported: number
  deleted: number
  photosSaved: number
  photosDeleted: number
  failedReferences: string[]
  errors: string[]
  dir: string | null
  xlsxPath: string | null
  message?: string
}

const ARCHIVE_MONTHS = 5
const CSV_FILENAME = 'bookings-archive.csv'
const XLSX_FILENAME = 'bookings-archive.xlsx'
const PHOTOS_DIRNAME = 'photos'

const CSV_HEADERS = [
  'Reference',
  'Facility',
  'Item',
  'Date',
  'Time',
  'Nights',
  'Hours',
  'Guests',
  'Name',
  'Contact',
  'Email',
  'Amount',
  'Payment',
  'Payment Status',
  'Paid Method',
  'Payment Reference',
  'Status',
  'Paid At',
  'Archived At',
  'Created At',
  'Receipt Photo (PC file)',
  'Valid ID Photo (PC file)',
] as const

// Serializes every export so concurrent archive/sweep calls can never
// corrupt the CSV or interleave XLSX regeneration.
let exportQueue: Promise<unknown> = Promise.resolve()
function withExportLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = exportQueue.then(fn, fn)
  exportQueue = run.catch(() => {})
  return run
}

export function getBookingArchiveDir(): string {
  const configured = process.env.BOOKING_ARCHIVE_DIR?.trim()
  if (configured) return path.resolve(configured)
  return path.join(process.cwd(), '.local-db', 'booking-exports')
}

export function isBookingArchiveEnabled(): boolean {
  if (process.env.BOOKING_ARCHIVE_DIR?.trim()) return true
  return process.env.NODE_ENV !== 'production'
}

/** Local YYYY-MM-DD string `months` months in the past. */
export function archiveCutoffDateString(months = ARCHIVE_MONTHS): string {
  const d = new Date()
  d.setMonth(d.getMonth() - months)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function ensureDir(dir: string) {
  fs.mkdirSync(dir, { recursive: true })
}

function sanitizeFilenamePart(value: string): string {
  return value.replace(/[^A-Za-z0-9-_]+/g, '-').replace(/^-+|-+$/g, '') || 'booking'
}

function extensionFromMime(mime: string | null | undefined): string {
  if (!mime) return '.jpg'
  const m = mime.toLowerCase()
  if (m.includes('png')) return '.png'
  if (m.includes('webp')) return '.webp'
  return '.jpg'
}

function extensionFromUrl(url: string): string | null {
  const match = url.split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)
  if (!match) return null
  const ext = `.${match[1].toLowerCase()}`
  return ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : null
}

/**
 * Saves one photo (remote URL, data URL, or local /uploads path) into the
 * photos folder. Returns the saved filename. Throws on failure so callers
 * can keep that booking out of the deletion sweep.
 */
async function savePhotoToPc(
  url: string,
  reference: string,
  kind: 'receipt' | 'id',
  photosDir: string,
): Promise<string> {
  const base = `${sanitizeFilenamePart(reference)}-${kind}`

  if (url.startsWith('data:')) {
    const comma = url.indexOf(',')
    if (comma === -1) throw new Error(`Malformed data URL for ${reference}`)
    const header = url.slice(0, comma)
    const mime = header.match(/^data:([^;,]+)/)?.[1]
    const filename = `${base}${extensionFromMime(mime)}`
    const target = path.join(photosDir, filename)
    if (!fs.existsSync(target) || fs.statSync(target).size === 0) {
      fs.writeFileSync(target, Buffer.from(url.slice(comma + 1), 'base64'))
    }
    return filename
  }

  if (url.startsWith('http://') || url.startsWith('https://')) {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new Error(`Photo download failed (${res.status}) for ${reference}`)
    const ext = extensionFromUrl(url) || extensionFromMime(res.headers.get('content-type'))
    const filename = `${base}${ext}`
    const target = path.join(photosDir, filename)
    if (!fs.existsSync(target) || fs.statSync(target).size === 0) {
      const buffer = Buffer.from(await res.arrayBuffer())
      if (buffer.length === 0) throw new Error(`Downloaded photo is empty for ${reference}`)
      fs.writeFileSync(target, buffer)
    }
    return filename
  }

  if (url.startsWith('/')) {
    const ext = extensionFromUrl(url) || '.jpg'
    const filename = `${base}${ext}`
    const target = path.join(photosDir, filename)
    const source = path.join(process.cwd(), 'public', url)
    if (!fs.existsSync(source)) throw new Error(`Local photo not found for ${reference}: ${url}`)
    if (!fs.existsSync(target) || fs.statSync(target).size === 0) {
      fs.copyFileSync(source, target)
    }
    return filename
  }

  throw new Error(`Unsupported photo URL for ${reference}`)
}

function isoOrEmpty(value: Date | string | null | undefined): string {
  if (!value) return ''
  const d = value instanceof Date ? value : new Date(value)
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString()
}

function csvEscape(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  let i = 0
  while (i < text.length) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i += 2
        } else {
          inQuotes = false
          i += 1
        }
      } else {
        field += ch
        i += 1
      }
    } else if (ch === '"') {
      inQuotes = true
      i += 1
    } else if (ch === ',') {
      row.push(field)
      field = ''
      i += 1
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(field)
      field = ''
      rows.push(row)
      row = []
      i += 1
    } else {
      field += ch
      i += 1
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ''))
}

// ---------------------------------------------------------------------------
// Minimal .xlsx writer (stored zip entries, inline strings). The workbook is
// regenerated from the CSV on every export, so no append-parsing is needed.
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buffer.length; i++) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getFullYear())
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  }
}

function buildZip(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const { time, date } = dosDateTime(new Date())
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.name, 'utf8')
    const crc = crc32(entry.data)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(0, 8) // stored
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(entry.data.length, 18)
    local.writeUInt32LE(entry.data.length, 22)
    local.writeUInt16LE(nameBuffer.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, nameBuffer, entry.data)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(time, 12)
    central.writeUInt16LE(date, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(entry.data.length, 20)
    central.writeUInt32LE(entry.data.length, 24)
    central.writeUInt16LE(nameBuffer.length, 28)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBuffer)

    offset += local.length + nameBuffer.length + entry.data.length
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)

  return Buffer.concat([...localParts, ...centralParts, end])
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function columnLetter(index: number): string {
  let n = index + 1
  let letters = ''
  while (n > 0) {
    const rem = (n - 1) % 26
    letters = String.fromCharCode(65 + rem) + letters
    n = Math.floor((n - 1) / 26)
  }
  return letters
}

const NUMERIC_COLUMNS = new Set([6, 7, 8, 12]) // Nights, Hours, Guests, Amount (0-based)

function buildXlsxFromRows(rows: string[][]): Buffer {
  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, colIndex) => {
          if (value === '') return ''
          const ref = `${columnLetter(colIndex)}${rowIndex + 1}`
          if (rowIndex > 0 && NUMERIC_COLUMNS.has(colIndex) && /^-?\d+(\.\d+)?$/.test(value)) {
            return `<c r="${ref}"><v>${value}</v></c>`
          }
          return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`
        })
        .join('')
      return `<row r="${rowIndex + 1}">${cells}</row>`
    })
    .join('')

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Bookings Archive" sheetId="1" r:id="rId1"/></sheets></workbook>`
  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`

  return buildZip([
    { name: '[Content_Types].xml', data: Buffer.from(contentTypes, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(rels, 'utf8') },
    { name: 'xl/workbook.xml', data: Buffer.from(workbook, 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(workbookRels, 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sheet, 'utf8') },
  ])
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

function bookingToCsvRow(
  booking: BookingRecord,
  receiptPhoto: string,
  idPhoto: string,
): string[] {
  return [
    booking.reference,
    booking.facility,
    booking.itemName,
    booking.date,
    booking.time,
    booking.nights === null ? '' : String(booking.nights),
    booking.hours === null ? '' : String(booking.hours),
    String(booking.guests),
    booking.name ?? '',
    booking.contact ?? '',
    booking.email ?? '',
    String(booking.amount),
    booking.payment,
    booking.paymentStatus,
    booking.paidMethod ?? '',
    booking.paymentReference ?? '',
    booking.status,
    isoOrEmpty(booking.paidAt),
    isoOrEmpty(booking.archivedAt),
    isoOrEmpty(booking.createdAt),
    receiptPhoto,
    idPhoto,
  ]
}

/**
 * Saves bookings to this PC (CSV + regenerated XLSX + photos). Bookings
 * whose reference is already in the CSV are not appended again, but their
 * photos are still ensured. Returns per-booking failures so the sweep can
 * keep failed bookings in the database.
 */
export function exportBookingsToPc(bookings: BookingRecord[]): Promise<BookingExportResult> {
  return withExportLock(async () => {
    const dir = getBookingArchiveDir()
    const photosDir = path.join(dir, PHOTOS_DIRNAME)
    ensureDir(photosDir)

    const csvPath = path.join(dir, CSV_FILENAME)
    const xlsxPath = path.join(dir, XLSX_FILENAME)

    let csvText = ''
    if (fs.existsSync(csvPath)) {
      csvText = fs.readFileSync(csvPath, 'utf8')
    }
    if (!csvText.trim()) {
      csvText = `${[...CSV_HEADERS].join(',')}\n`
    }
    const existingRefs = new Set(
      parseCsv(csvText)
        .slice(1)
        .map((row) => row[0])
        .filter(Boolean),
    )

    const errors: string[] = []
    const failedReferences: string[] = []
    let photosSaved = 0

    for (const booking of bookings) {
      let receiptPhoto = booking.paymentReceiptUrl ?? ''
      let idPhoto = booking.validIdUrl ?? ''
      let failed = false

      if (booking.paymentReceiptUrl) {
        try {
          receiptPhoto = await savePhotoToPc(booking.paymentReceiptUrl, booking.reference, 'receipt', photosDir)
          photosSaved += 1
        } catch (err: any) {
          failed = true
          errors.push(`${booking.reference} receipt photo: ${err?.message || String(err)}`)
        }
      }
      if (booking.validIdUrl) {
        try {
          idPhoto = await savePhotoToPc(booking.validIdUrl, booking.reference, 'id', photosDir)
          photosSaved += 1
        } catch (err: any) {
          failed = true
          errors.push(`${booking.reference} valid ID photo: ${err?.message || String(err)}`)
        }
      }

      if (failed) failedReferences.push(booking.reference)

      if (!existingRefs.has(booking.reference)) {
        const line = bookingToCsvRow(booking, receiptPhoto, idPhoto).map(csvEscape).join(',')
        csvText += `${line}\n`
        existingRefs.add(booking.reference)
      }
    }

    fs.writeFileSync(csvPath, csvText, 'utf8')
    fs.writeFileSync(xlsxPath, buildXlsxFromRows(parseCsv(csvText)))

    return {
      exported: bookings.length,
      photosSaved,
      failedReferences,
      errors,
      csvPath,
      xlsxPath,
      dir,
    }
  })
}

/** Saves a single just-archived booking to this PC. No-op when not local. */
export async function saveArchivedBookingToPc(booking: BookingRecord): Promise<void> {
  if (!isBookingArchiveEnabled()) return
  await exportBookingsToPc([booking])
}

/**
 * Removes restored bookings from the PC archive — the mirror of
 * saveArchivedBookingToPc. Their rows are taken out of the Excel file
 * (bookings-archive.xlsx + its CSV source) and their saved photo copies
 * are deleted from the photos folder, so the PC archive always reflects
 * what is currently archived in the system. The bookings themselves stay
 * in the database (restored to the active list) with their Supabase
 * photos untouched. No-op when not local or when nothing was exported.
 */
export async function removeArchivedBookingsFromPc(
  references: string[],
): Promise<{ removed: number }> {
  if (!isBookingArchiveEnabled() || references.length === 0) return { removed: 0 }

  return withExportLock(async () => {
    const dir = getBookingArchiveDir()
    const csvPath = path.join(dir, CSV_FILENAME)
    if (!fs.existsSync(csvPath)) return { removed: 0 }

    const targets = new Set(references)
    const rows = parseCsv(fs.readFileSync(csvPath, 'utf8'))
    if (rows.length <= 1) return { removed: 0 }

    const kept = rows.filter((row, index) => index === 0 || !targets.has(row[0]))
    const removed = rows.length - kept.length
    if (removed === 0) return { removed: 0 }

    const csvText = `${kept.map((row) => row.map(csvEscape).join(',')).join('\n')}\n`
    fs.writeFileSync(csvPath, csvText, 'utf8')
    fs.writeFileSync(path.join(dir, XLSX_FILENAME), buildXlsxFromRows(kept))

    const photosDir = path.join(dir, PHOTOS_DIRNAME)
    if (fs.existsSync(photosDir)) {
      const prefixes = references.map((ref) => `${sanitizeFilenamePart(ref)}-`)
      for (const file of fs.readdirSync(photosDir)) {
        if (prefixes.some((prefix) => file.startsWith(prefix))) {
          try {
            fs.unlinkSync(path.join(photosDir, file))
          } catch {}
        }
      }
    }

    return { removed }
  })
}

/** Removes a single just-restored booking from the PC archive. */
export async function removeArchivedBookingFromPc(booking: {
  reference: string
}): Promise<void> {
  await removeArchivedBookingsFromPc([booking.reference])
}

// ---------------------------------------------------------------------------
// Supabase Storage deletion (after the PC copy is verified)
// ---------------------------------------------------------------------------

function parseStorageObject(url: string): { bucket: string; objectPath: string } | null {
  try {
    const parsed = new URL(url)
    const marker = '/storage/v1/object/public/'
    const idx = parsed.pathname.indexOf(marker)
    if (idx === -1) return null
    const rest = parsed.pathname.slice(idx + marker.length)
    const slash = rest.indexOf('/')
    if (slash <= 0) return null
    return {
      bucket: decodeURIComponent(rest.slice(0, slash)),
      objectPath: rest.slice(slash + 1),
    }
  } catch {
    return null
  }
}

async function deleteStorageObject(url: string): Promise<boolean> {
  const target = parseStorageObject(url)
  if (!target) return false
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!supabaseUrl || !serviceKey) return false

  const res = await fetch(
    `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/${target.bucket}/${target.objectPath}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        apikey: serviceKey,
      },
      signal: AbortSignal.timeout(20_000),
    },
  )
  return res.ok
}

// ---------------------------------------------------------------------------
// 5-month sweep
// ---------------------------------------------------------------------------

export async function archiveOldBookings(options: { dryRun?: boolean } = {}): Promise<ArchiveSweepResult> {
  const cutoff = archiveCutoffDateString()
  const enabled = isBookingArchiveEnabled()
  const base: ArchiveSweepResult = {
    dryRun: Boolean(options.dryRun),
    enabled,
    cutoff,
    eligible: 0,
    exported: 0,
    deleted: 0,
    photosSaved: 0,
    photosDeleted: 0,
    failedReferences: [],
    errors: [],
    dir: null,
    xlsxPath: null,
  }

  const bookings = (await prisma.booking.findMany({
    where: { date: { lt: cutoff } },
    orderBy: { date: 'asc' },
  })) as unknown as BookingRecord[]
  const eligible = bookings.filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.date))
  base.eligible = eligible.length

  if (options.dryRun) return base
  if (eligible.length === 0) return base

  if (!enabled) {
    base.message =
      'Bookings are eligible, but this server is not running locally, so files cannot be saved to your PC. Run the app on your PC (npm run dev) or set BOOKING_ARCHIVE_DIR, then try again. Nothing was deleted.'
    return base
  }

  const exportedResult = await exportBookingsToPc(eligible)
  base.exported = exportedResult.exported
  base.photosSaved = exportedResult.photosSaved
  base.errors.push(...exportedResult.errors)
  base.failedReferences = [...exportedResult.failedReferences]
  base.dir = exportedResult.dir
  base.xlsxPath = exportedResult.xlsxPath

  const failed = new Set(exportedResult.failedReferences)
  for (const booking of eligible) {
    if (failed.has(booking.reference)) continue
    try {
      const deleted = (await prisma.booking.delete({
        where: { id: booking.id },
      })) as unknown as BookingRecord | null
      // The local fallback in lib/prisma.ts resolves {} when the DB is
      // unreachable; only a real deleted record proves the row is gone.
      if (!deleted || deleted.reference !== booking.reference) {
        base.errors.push(`${booking.reference}: database delete could not be verified, kept in database`)
        continue
      }
      base.deleted += 1

      for (const url of [booking.paymentReceiptUrl, booking.validIdUrl]) {
        if (url && parseStorageObject(url)) {
          try {
            if (await deleteStorageObject(url)) {
              base.photosDeleted += 1
            } else {
              base.errors.push(`${booking.reference}: photo saved to PC but could not be deleted from Supabase Storage (check SUPABASE_SERVICE_ROLE_KEY)`)
            }
          } catch (err: any) {
            base.errors.push(`${booking.reference}: photo storage delete failed: ${err?.message || String(err)}`)
          }
        }
      }
    } catch (err: any) {
      base.errors.push(`${booking.reference}: ${err?.message || String(err)}`)
    }
  }

  return base
}

// ---------------------------------------------------------------------------
// Automatic sweep: throttled, fire-and-forget, local servers only.
// ---------------------------------------------------------------------------

const AUTO_SWEEP_INTERVAL_MS = 6 * 60 * 60 * 1000
let lastAutoSweepAt = 0
let autoSweepRunning = false

export function maybeAutoArchiveOldBookings(): void {
  if (!isBookingArchiveEnabled()) return
  const now = Date.now()
  if (autoSweepRunning || now - lastAutoSweepAt < AUTO_SWEEP_INTERVAL_MS) return
  lastAutoSweepAt = now
  autoSweepRunning = true
  void archiveOldBookings()
    .then((result) => {
      if (result.deleted > 0 || result.errors.length > 0) {
        console.warn(
          `Booking storage sweep: exported=${result.exported} deleted=${result.deleted} photosDeleted=${result.photosDeleted} errors=${result.errors.length}`,
        )
      }
    })
    .catch((err) => {
      console.warn('Booking storage sweep failed:', err)
    })
    .finally(() => {
      autoSweepRunning = false
    })
}
