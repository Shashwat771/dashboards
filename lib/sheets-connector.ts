'use client'

/**
 * Google Sheets Live Polling — client-side only.
 *
 * Workflow:
 *   1. extractSheetId(url)  → pulls the ID from a normal Sheets URL
 *   2. buildCsvUrl(id)      → builds the public CSV export endpoint
 *   3. useSheetPolling(url, intervalMs)
 *        → fetches CSV, parses via the existing parseCSV helper,
 *          pushes rows into the DataViz store, then repeats every Nms.
 *
 * No backend, no API routes, no env vars. All client-side.
 */

import { useEffect } from 'react'
import { useDataViz } from './dataviz-store'

/**
 * Extract the Sheet ID from any normal Google Sheets browser URL.
 * Pattern matched: /spreadsheets/d/SHEET_ID/
 */
export function extractSheetId(url: string): string | null {
  if (!url || typeof url !== 'string') return null
  const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)
  return match ? match[1] : null
}

/**
 * Build the public CSV export URL for the first sheet (sheet=0) of a Sheet.
 */
export function buildCsvUrl(sheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=0`
}

export type SheetStatus = 'live' | 'paused' | 'error'

export interface UseSheetPollingResult {
  status: SheetStatus
  lastSyncedAt: Date | null
  pause: () => void
  resume: () => void
}

/**
 * React hook — registers a sheet for live polling.
 *
 * Internally the actual polling loop lives inside DataVizProvider so it
 * survives the Landing → Dashboard component transition. This hook is the
 * registration entry-point: on mount it calls connectSheet(url, intervalMs),
 * which kicks off the first fetch immediately and starts the interval.
 *
 * Returns reactive state + pause/resume controls.
 */
export function useSheetPolling(
  sheetUrl: string,
  intervalMs: number,
): UseSheetPollingResult {
  const {
    connectSheet,
    pauseSheet,
    resumeSheet,
    sheetStatus,
    sheetLastSyncedAt,
  } = useDataViz()

  // Kick off (or update) polling whenever URL/interval change.
  useEffect(() => {
    if (!sheetUrl) return
    connectSheet(sheetUrl, intervalMs)
    // Intentionally NOT clearing the interval on unmount —
    // polling is owned by the provider and must survive the
    // Landing → Dashboard transition. Tear-down happens when
    // disconnectSheet() is called or the provider itself unmounts.
  }, [sheetUrl, intervalMs, connectSheet])

  // Map store's internal status ('idle' | 'live' | 'paused' | 'error') to
  // the public 3-state contract. 'idle' is treated as 'paused' for callers.
  const status: SheetStatus =
    sheetStatus === 'live' || sheetStatus === 'error' ? sheetStatus : 'paused'

  return {
    status,
    lastSyncedAt: sheetLastSyncedAt,
    pause: pauseSheet,
    resume: resumeSheet,
  }
}
