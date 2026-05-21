# v12.1 — Mobile AI charts, CMD scroll fix & delete actions

## Issues fixed

### 1. AI panel charts not rendering on mobile
**Problem.** The AI drawer used both `overflow-hidden` and `overflow-y-auto` on the same
container together with a `max-h-[92vh]` (no definite height). That made the inner
`flex-1 overflow-y-auto` chat area collapse and forced the whole panel to scroll
instead. Because the chart bubble (`.bubble-ai`, `max-width: 92%`) was reporting
a 0-px width during the open animation, `<ResponsiveContainer width="100%">`
measured zero and didn’t paint the chart.

**Fix.**
- `components/dataviz/AiPanel.tsx` — gave the mobile sheet a definite height
  (`h-[92vh]`) and removed the double scroll / extra padding so the inner
  `flex-1` chat list scrolls correctly.
- `app/globals.css` — added a `.bubble-ai-wide` modifier (full-width, slimmer
  padding) for SQL/chart turns so Recharts gets a real width on mobile.
- `components/dataviz/AiSqlResult.tsx` — sub-chart cards now use
  `p-2.5 sm:p-4`, the chart frame gets `w-full min-w-0` with `minHeight: 240`
  so the chart is always visible even before the responsive measure fires.

### 2. Command palette: list could not be scrolled on mobile
**Problem.** The cmdk `[cmdk-list]` was sized by content because the sheet only
had `max-h-[88vh]`. With no definite container height, the flex-1 list never
became scrollable.

**Fix.**
- `components/dataviz/CommandPalette.tsx` — sheet now has `h-[88vh]` on mobile
  (`sm:h-auto sm:max-h-[70vh]` on desktop).
- `app/globals.css` — `[cmdk-list]` now explicitly gets
  `flex: 1 1 0%`, `min-height: 0`, `max-height: 100%`, `overflow-y: auto`
  and `overscroll-behavior: contain`.

### 3. Delete actions in AI panel
- Each AI message now has a small **✕ delete** button next to the user bubble
  (`data-testid="ai-turn-delete-{i}"`) — removes that turn from the chat.
- Each **chart card** has its own trash button
  (`data-testid="ai-sql-delete-{i}"`) — removes that one chart from the result
  group. When all charts in a turn are removed the panel shows an
  *"All charts removed."* note.
- A new **Clear** button in the header
  (`data-testid="ai-panel-clear-all"`) wipes all messages after a confirm
  prompt.

## Files touched
- `components/dataviz/AiPanel.tsx`
- `components/dataviz/AiSqlResult.tsx`
- `components/dataviz/CommandPalette.tsx`
- `app/globals.css`

## Verification
- `npx next build` ✔ compiled successfully.
- `npx tsc --noEmit` ✔ no new errors introduced.
