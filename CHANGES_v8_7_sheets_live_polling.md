# DataViz Studio v8.7 — Google Sheets Live Polling

## What's new

A new **Live polling connector for Google Sheets** is now available on the
landing page. Paste a public Google Sheets URL, pick a refresh interval
(30s / 1m / 5m), click **Connect**, and the dashboards update automatically
on every poll.

All processing is **100% client-side** — no backend, no API routes, no env vars.

## Files added

- `lib/sheets-connector.ts`
  - `extractSheetId(url)` — pulls the ID from a normal Sheets URL.
  - `buildCsvUrl(sheetId)` — constructs the `/export?format=csv&sheet=0` URL.
  - `useSheetPolling(url, intervalMs)` — React hook returning
    `{ status, lastSyncedAt, pause, resume }`.

## Files modified

- `lib/dataviz-store.tsx`
  - New state: `sheetUrl`, `sheetIntervalMs`, `sheetStatus`, `sheetLastSyncedAt`,
    `sheetError`.
  - New actions: `connectSheet`, `pauseSheet`, `resumeSheet`,
    `disconnectSheet`, `loadDataFromSheet`.
  - New `useEffect` polling driver inside `DataVizProvider` — owns the
    `setInterval`, performs the fetch, reuses the existing `parseCSV` helper
    by wrapping the response text in a synthetic `File`, and calls
    `loadDataFromSheet` on success. The driver lives at provider level so
    polling survives the Landing → Dashboard transition.

- `components/dataviz/LandingPage.tsx`
  - New `<SheetConnectCard />` rendered directly below the file dropzone with:
    - URL input (`Paste Google Sheets URL`)
    - 30s / 1m / 5m segmented control
    - Connect button (calls `useSheetPolling`)
    - Helper line:
      `Open your Sheet → File → Share → Anyone with link can view → copy URL from address bar`
    - Inline live / error indicators

- `components/dataviz/Topbar.tsx`
  - New live status chip:
    - **Live**: green pulsing dot · `Live` · sheet name (truncated to 20) ·
      `Last synced Ns ago` (updates every second) · **Pause** button.
    - **Paused**: grey dot · `Paused` · last-sync info · **Resume** button.
    - **Error**: red dot · `Sync failed` · **Retry** button.
  - Error message:
    `Sheet not accessible. Make sure it is set to Anyone with link can view in Google Sheets and try again.`

## Constraints honoured

- TypeScript throughout, matches existing code style (Tailwind + lucide-react).
- Existing dashboards untouched — they re-render automatically because they
  already react to `rawData` changes.
- Existing file upload flow untouched.
- No new dependencies installed.
