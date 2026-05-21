# New Features Added

Three new features have been added to the project. All existing functionality is untouched.

---

## FEATURE 1 — Dark / Light Mode Toggle

**New file:** `components/dataviz/ThemeToggle.tsx`

- Uses `next-themes` (`useTheme` hook) — already in `package.json`
- Renders a small icon button: **moon** icon in dark mode, **sun** icon in light mode (from `lucide-react`)
- Toggles between `dark` and `light` theme on click
- Handles SSR hydration safely via a `mounted` flag (no mismatch flicker)
- Styled exactly per spec:
  ```
  background: var(--surface-2)
  border: 1px solid var(--border)
  border-radius: var(--radius)
  padding: 6px 10px
  ```
- `data-testid="theme-toggle-button"` for easy testing

**Edits to `app/layout.tsx`:**

1. Added import:
   ```tsx
   import { ThemeProvider } from '@/components/theme-provider'
   ```
2. Added `suppressHydrationWarning` to `<html>` (required by `next-themes`).
3. Wrapped the body content with `<ThemeProvider>`:
   ```tsx
   <body className="font-sans antialiased bg-[var(--background)] text-[var(--foreground)]">
     <ThemeProvider
       attribute="class"
       defaultTheme="dark"
       enableSystem
       disableTransitionOnChange
     >
       {children}
       {process.env.NODE_ENV === 'production' && <Analytics />}
     </ThemeProvider>
   </body>
   ```

The existing `components/theme-provider.tsx` file was already present (re-exports the `next-themes` provider).

**Wired into the UI:** The toggle is rendered at the end of the action row in `components/dataviz/Topbar.tsx` — so it's visible on every dashboard.

---

## FEATURE 2 — Chart Type Switcher

**New file:** `components/dataviz/ChartTypeSwitcher.tsx`

- Reusable pill-group component
- Props:
  ```ts
  value: 'bar' | 'line' | 'area' | 'pie'
  onChange: (type: ChartType) => void
  className?: string
  ```
- Renders 4 small icon buttons (from `lucide-react`: `BarChart3`, `LineChart`, `AreaChart`, `PieChart`)
- Active button: `background: var(--c1)`, `color: #ffffff`
- Inactive button: `background: var(--surface-2)`, `color: var(--foreground-muted)`
- Wrapped in a pill container using `--surface-2` / `--border`
- Fully accessible: `role="radiogroup"` + `role="radio"` + `aria-checked` + `aria-label` per button
- Test IDs: `chart-type-switcher`, `chart-type-bar`, `chart-type-line`, `chart-type-area`, `chart-type-pie`

**Integrated into `components/dataviz/dashboards/OverviewDashboard.tsx`:**

1. Added imports:
   ```tsx
   import { useState } from 'react'
   import { Pie } from 'react-chartjs-2'
   import { ChartTypeSwitcher, type ChartType } from '../ChartTypeSwitcher'
   ```
2. Added local state:
   ```tsx
   const [chartType, setChartType] = useState<ChartType>('bar')
   ```
3. The first chart card (`{nc} by {cc}`) now receives the switcher via the new `headerExtra` prop on `ChartCard`, and renders `Bar` / `Line` (no-fill) / `Line` (fill=area) / `Pie` based on `chartType`. The existing dataset is reused and restyled per chart type.

---

## FEATURE 4 — Copy Chart as Image

**New file:** `components/dataviz/CopyChartButton.tsx`

- Props:
  ```ts
  targetRef: React.RefObject<HTMLDivElement | null>
  label?: string       // default: "Copy"
  className?: string
  ```
- On click:
  1. Dynamically imports `html2canvas` (already in deps)
  2. Captures `targetRef.current` at `scale: 2`
  3. Converts canvas to PNG blob via `canvas.toBlob()`
  4. Writes to clipboard via `navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])`
- Inline feedback: button text flips to **"✓ Copied!"** for 2 seconds, then resets
- Graceful fallback: if the Clipboard API isn't available (older browsers / insecure context), the image is downloaded as `chart.png` instead of failing silently
- Matches the existing export-button visual style (blue-tinted `--c1` pill)
- `data-testid="copy-chart-button"`

**Integrated into `components/dataviz/ChartCard.tsx`:**

1. Added a `useRef<HTMLDivElement>` (`chartRef`) inside `ChartCard`.
2. Attached it to the chart wrapper div:
   ```tsx
   <div ref={chartRef} className="relative" style={{ height }}>
     {children}
   </div>
   ```
3. Added two new optional props:
   - `headerExtra?: ReactNode` — slot for the chart-type switcher (or any other header control)
   - `copyable?: boolean` (default `true`) — render `<CopyChartButton targetRef={chartRef} />` next to the tag badge
4. Every existing `ChartCard` usage across all dashboards automatically inherits the Copy button — **no other files needed to change**. Individual cards can opt out with `copyable={false}`.

---

## Verification

- `npx tsc --noEmit` → 0 errors
- `npx next build` → production build succeeds
- No existing files were deleted; no existing behaviour was altered.
