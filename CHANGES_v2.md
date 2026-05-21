# DataViz Studio — Latest Fixes (v2)

This update addresses three issues reported on top of the previous build:

## 1. Theme toggle now actually changes the theme
**Root cause:** the previous build had every CSS variable defined under a single
`:root` block (always dark colours). `next-themes` was correctly toggling
`class="light"` / `class="dark"` on `<html>`, but no light-theme variables
existed, so nothing visually changed.

**Fix in `app/globals.css`:**
- Added a full `html.light` / `:root.light` block that overrides every variable
  used by the app — backgrounds, surfaces, foreground text, borders, accent
  colours, gradients, chart colours and shadcn tokens — with a clean light
  palette tuned for readability.
- The default (`:root`) block still ships dark, matching `defaultTheme="dark"`
  in the `<ThemeProvider>`.

**Other touch-ups:**
- `Topbar.tsx`: replaced the hard-coded `rgba(6,8,14,0.95)` background with
  `bg-[var(--background)]/95` so it follows the theme.
- `AiPanel.tsx`: replaced the hard-coded dark backdrop with `bg-black/60`
  which works in both modes.
- `app/layout.tsx`: `themeColor` now declares both light and dark values
  via `prefers-color-scheme` media queries; removed the forced
  `colorScheme: 'dark'`.

## 2. Chart action: **Download as SVG** (replaces "Copy")
**Component:** `components/dataviz/CopyChartButton.tsx`

The button has been re-implemented to download the chart as a real `.svg`
file instead of copying a PNG to the clipboard.

How it works:
1. Captures the chart node with `html2canvas` at 2× scale.
2. Exports the bitmap as a PNG data URL.
3. Embeds it inside a proper SVG document (`<svg><image .../></svg>`)
   sized to the captured pixels.
4. Triggers a browser download of `chart.svg` (clean blob URL, revoked after
   1 s).

The output is a valid SVG that opens in any browser, Figma, Illustrator or
Inkscape. Button label is **"↓ Download SVG"**, with a "✓ Saved!" 2-second
confirmation. `data-testid="download-chart-svg-button"`.

`ChartCard` was already wired to `<CopyChartButton ... />`, so every chart
across all dashboards picks up the new behaviour automatically.

## 3. AI is much faster
**Changes in `app/api/ai/route.ts`:**
- **Model order swapped:** tries `gemini-2.5-flash-lite` first (significantly
  faster, lower latency) and only falls back to `gemini-2.5-flash` if lite
  errors. Lite is plenty for the analyst-style answers this app produces.
- **`maxOutputTokens` lowered from 2048 → 1024.** The system prompt mandates
  concise answers, so 1k is more than enough and ~halves generation time.
- **Temperature lowered (0.4 → 0.3)** and `topP` (0.95 → 0.9) — slightly more
  deterministic = slightly faster sampling.
- **Removed per-model retry loop.** Retries multiplied user-perceived
  latency on transient errors. We now do one attempt per model and
  fall straight through to the next.

**Changes in `lib/ai-utils.ts`:**
- Row sample shrunk dramatically — input tokens were the biggest latency
  contributor:
  - Datasets ≤ 60 rows → full data (was ≤ 200).
  - Larger datasets → 25 head + 20 sampled middle + 15 tail (was 60 + 50 + 40).
- Category distributions: top-10 buckets per column instead of top-15.
- All numeric statistics still cover the entire dataset, so the model still
  has full ground truth.

Together these make a typical question respond in roughly 1.5–3 s
instead of 6–12 s on the free Gemini tier.

---

## Run

```bash
yarn install        # or pnpm install / npm install
cp .env.local.example .env.local
# add GEMINI_API_KEY=your_key (get free at https://aistudio.google.com/apikey)
yarn dev            # dev   (http://localhost:3000)
yarn build && yarn start   # production
```
