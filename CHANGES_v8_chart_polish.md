# v8 — Chart Polish (Top 7)

Drop-in upgrade to `components/dataviz/AiSqlResult.tsx`. No backend / SQL / store changes.

## What changed

1. **Value labels on bars / pie slices**
   - Bars: `<LabelList>` on top, mono 10px bold, auto-hidden when bar is < 6% of max (avoids clutter).
   - Pie: percent labels rendered inside slices; slices < 5% are unlabeled to keep the donut clean.

2. **Smart number formatting (`smartFormat`)**
   - Auto-detects from column name:
     - `pct|percent|rate|ratio|share` → `42.3%` (auto-multiplies if value ≤ 1)
     - `price|revenue|cost|sales|profit|amount|usd|spend|gmv|aov|arpu` → `$1.2M`
     - Otherwise compact: `847`, `1.2K`, `3.4M`, `2.1B`
   - Applied in: bar/line/pie tooltips, axis tick formatters, table cells, KPI card.

3. **Top-N + "Other" bucket**
   - Bars: top 12 + "Other" lump (sorted by value desc).
   - Pie: top 7 + "Other".
   - "Other" rows are colored neutral and are non-clickable for cross-filter.

4. **Sorted bars** — bars are sorted descending by Y before rendering.

5. **Donut with center total**
   - Pie now has `innerRadius={55}` → donut.
   - Center shows the sum of slices using `smartFormat(total, y)` + `TOTAL` mono caption.
   - Slice padding (`paddingAngle={1}`) and matching surface stroke for a sharper look.

6. **Custom brutalist tooltip (`<BrutalistTooltip>`)**
   - `border-2`, hard `3px 3px 0 var(--foreground)` shadow.
   - Mono body, display title, color swatch with border.
   - Used by every chart (bar / line / pie / scatter).

7. **Click-to-drill (cross-filter)**
   - Bars, pie slices, and line active dots fire `useDataViz().applyCrossFilter(x, value)` on click.
   - "Other" buckets are intentionally excluded.
   - Card meta line shows `· click to filter` hint when drill is wired up.

## Bonus polish (free with the rewrite)

- Diverging color: bars with negative Y render in `#f2506a` (red), positive in the default palette accent.
- `maxBarSize={48}` prevents cartoonishly wide bars on small datasets.
- `interval={0}` + truncated x-axis labels (10 chars + ellipsis) for long category names.
- Animation: 500ms `isAnimationActive` on bar / line / pie / scatter for smooth entrance.
- Cursor crosshair (line/scatter) and faint hover fill (bar) tied to `var(--foreground)`.

## Files touched

- `components/dataviz/AiSqlResult.tsx` — full rewrite (single file).

## Files NOT touched

- `lib/dataviz-store.tsx`, `lib/ai-sql-generator.ts`, `lib/ai-chart-picker.ts`, `lib/duckdb-client.ts`
- All dashboards, AI panel, topbar, modals.
- API routes / SQL pipeline / DuckDB.

## Notes

- `formatNumber` is still exported for any legacy import sites (now delegates to `smartFormat`).
- The cross-filter integration uses the existing `useDataViz().applyCrossFilter` API — no store changes were needed.
- Pre-existing TypeScript duplication in `lib/duckdb-client.ts` (lines 163-164) is left as-is, since `next.config.mjs` already has `typescript.ignoreBuildErrors: true`.
