/**
 * Local File-based State Store for Offline Development & Testing
 * Automatically used when Supabase DATABASE_URL is not yet configured or offline.
 * Persists data to .local-db/state-store.json so user actions persist across page reloads.
 */

import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = path.resolve(process.cwd(), '.local-db')
const STORE_PATH = path.join(DB_DIR, 'state-store.json')

function ensureDir() {
  if (!fs.existsSync(DB_DIR)) {
    try {
      fs.mkdirSync(DB_DIR, { recursive: true })
    } catch {}
  }
}

export function readLocalStore(): Record<string, any> {
  try {
    ensureDir()
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8')
      return JSON.parse(raw)
    }
  } catch {}
  return {}
}

export function writeLocalStore(store: Record<string, any>): void {
  try {
    ensureDir()
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8')
  } catch (err: any) {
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
