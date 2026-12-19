/**
 * Local File-based State Store for Offline Development & Testing
 * Automatically used when Supabase DATABASE_URL is not yet configured or offline.
 * Persists data to .local-db/state-store.json with an mtime-validated in-memory cache
 * to avoid redundant disk reads and JSON parses across high-frequency lookups.
 */

import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = path.resolve(process.cwd(), '.local-db')
const STORE_PATH = path.join(DB_DIR, 'state-store.json')

let cachedStore: Record<string, any> | null = null
let cachedMtimeMs = -1
let cachedSize = -1

function ensureDir() {
  if (!fs.existsSync(DB_DIR)) {
    try {
      fs.mkdirSync(DB_DIR, { recursive: true })
    } catch {}
  }
}

function cloneValue<T>(val: T): T {
  if (val === null || typeof val !== 'object') return val
  return typeof structuredClone === 'function' ? structuredClone(val) : JSON.parse(JSON.stringify(val))
}

export function readLocalStore(): Record<string, any> {
  try {
    ensureDir()
    if (!fs.existsSync(STORE_PATH)) {
      cachedStore = {}
      cachedMtimeMs = -1
      cachedSize = -1
      return {}
    }
    const stat = fs.statSync(STORE_PATH)
    if (cachedStore && stat.mtimeMs === cachedMtimeMs && stat.size === cachedSize) {
      return cloneValue(cachedStore)
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8')
    const parsed = JSON.parse(raw)
    const normalized = parsed && typeof parsed === 'object' ? parsed : {}
    cachedStore = normalized
    cachedMtimeMs = stat.mtimeMs
    cachedSize = stat.size
    return cloneValue(normalized)
  } catch {
    return {}
  }
}

export function writeLocalStore(store: Record<string, any>): void {
  try {
    ensureDir()
    const serialized = JSON.stringify(store, null, 2)
    fs.writeFileSync(STORE_PATH, serialized, 'utf8')
    const stat = fs.statSync(STORE_PATH)
    cachedStore = cloneValue(store)
    cachedMtimeMs = stat.mtimeMs
    cachedSize = stat.size
  } catch (err: any) {
    cachedStore = null
    cachedMtimeMs = -1
    cachedSize = -1
    console.warn('Could not write to .local-db/state-store.json:', err?.message)
  }
}

export function getLocalStateDocument(key: string): any | null {
  const store = readLocalStore()
  return store[key] !== undefined ? store[key] : null
}

export function setLocalStateDocument(key: string, data: any): any {
  const store = readLocalStore()
  store[key] = data
  writeLocalStore(store)
  return data
}
