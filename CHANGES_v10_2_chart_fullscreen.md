# v10.2 — Chart Fullscreen (Mobile Long-press + Pinch-zoom)

## What's new

### 1. New component: `ChartFullscreen.tsx`
A full-viewport modal designed for inspecting a single chart in detail.

Features:
- **Pinch-to-zoom** (1× → 4×) using two-finger gesture; the live zoom factor is
  shown in a chip in the top-right corner.
- **Pan** with one finger when zoomed in (> 1×).
- **Double-tap** toggles between 1× and 2× quickly.
- **Zoom controls bar** at the bottom: `−` / Reset / `+` (works on any device,
  perfect for desktop testing or accessibility).
- **Reset on open** — every time you re-enter, zoom and pan reset to defaults.
- **ESC** key closes the modal on desktop.
- **Body scroll locked** while open; `touch-action: none` while pinching.
- **Safe-area insets** respected (top/bottom notches on iOS).
- **Smooth spring transitions** between gesture frames; `will-change: transform`
  for hardware acceleration.
- A small floating "Pinch to zoom · Double-tap to toggle" hint appears for
  ~2 seconds when the modal opens (auto-fades).

### 2. ChartCard integration
- **Long-press** anywhere on the chart body for **500 ms** opens fullscreen.
  - Touch-move beyond 10 px cancels the long-press (so scrolling still works
    naturally — the gesture is opinionated but not greedy).
  - Light haptic feedback (`navigator.vibrate(12)`) when supported.
  - System context menu / iOS callout suppressed.
- A small **Expand** icon button appears on mobile next to Explain / Copy as a
  discoverable, accessible alternative for users who don't know about the
  long-press gesture.
- Fullscreen modal renders the **same children** at full viewport, so the chart
  library's internal responsive container fills the new size automatically.

### 3. Global CSS hooks
- `[data-testid="chart-fullscreen-stage"] .recharts-responsive-container` and
  `canvas` are forced to `width: 100% / height: 100%` so charts re-flow to the
  fullscreen size.
- `-webkit-touch-callout: none` is applied to all chart cards to prevent iOS's
  "Save image / Copy" sheet from interrupting the long-press gesture.

## Files changed
| File | Change |
| --- | --- |
| `components/dataviz/ChartFullscreen.tsx` | **new** |
| `components/dataviz/ChartCard.tsx` | long-press + Expand button + render `<ChartFullscreen>` |
| `app/globals.css` | fullscreen stage CSS hooks |

## Test IDs added
- `chart-fullscreen`, `chart-fullscreen-stage`, `chart-fullscreen-close`
- `chart-fullscreen-zoom-in`, `chart-fullscreen-zoom-out`, `chart-fullscreen-reset`
- `chart-fullscreen-zoom-indicator`, `chart-fullscreen-hint`
- `chart-fullscreen-btn-{title}` (per-card Expand button)

## Compatibility
- Desktop layout is **unchanged**. The Expand button is `sm:hidden`; long-press
  is naturally a no-op on a mouse.
- Works with any chart already wrapped in `<ChartCard>` (Recharts, Chart.js,
  custom canvas/SVG) — no per-chart code changes needed.
