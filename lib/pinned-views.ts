// Lightweight localStorage-backed "pin" for AI SQL views.
// Persists pins across reloads and powers the Custom Views dashboard tab.

import type { ChartKind } from './ai-sql-generator'

export interface PinnedView {
  id: string
  title: string
  sql: string
  chart: ChartKind
  x: string | null
  y: string | null
  explanation: string
  createdAt: number
}

const KEY = 'dataviz.pinnedViews.v1'
const EVENT = 'dataviz:pinned-views-changed'

function readAll(): PinnedView[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as PinnedView[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeAll(views: PinnedView[]): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(KEY, JSON.stringify(views))
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT))
  }
}

export function listPinned(): PinnedView[] {
  return readAll()
}

export function pinView(view: Omit<PinnedView, 'id' | 'createdAt'>): PinnedView {
  const entry: PinnedView = {
    ...view,
    id: `view-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  }
  const all = [entry, ...readAll()].slice(0, 50)
  writeAll(all)
  return entry
}

export function unpinView(id: string): void {
  const all = readAll().filter((v) => v.id !== id)
  writeAll(all)
}

export function renameView(id: string, title: string): void {
  const trimmed = title.trim()
  if (!trimmed) return
  const all = readAll().map((v) => (v.id === id ? { ...v, title: trimmed } : v))
  writeAll(all)
}

export function reorderView(id: string, dir: -1 | 1): void {
  const all = readAll()
  const idx = all.findIndex((v) => v.id === id)
  if (idx < 0) return
  const target = idx + dir
  if (target < 0 || target >= all.length) return
  const next = [...all]
  const [moved] = next.splice(idx, 1)
  next.splice(target, 0, moved)
  writeAll(next)
}

// Subscribe to any pinned-views change (pin/unpin/rename/reorder).
// Returns an unsubscribe function.
export function subscribePinnedViews(cb: () => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = () => cb()
  const storageHandler = (e: StorageEvent) => {
    if (e.key === KEY) cb()
  }
  window.addEventListener(EVENT, handler)
  window.addEventListener('storage', storageHandler)
  return () => {
    window.removeEventListener(EVENT, handler)
    window.removeEventListener('storage', storageHandler)
  }
}
