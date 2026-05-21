# v7 — Custom Views tab (Session 3)

Adds the 10th dashboard tab: **My Views** (📌). Every AI answer you pin becomes a live card here.

## What's new

- **New tab: `custom-views`** — wired into `DASHBOARD_TABS`, `TabsBar`, and `Dashboard` router.
- **`CustomViewsDashboard`** — grid of cards, each driven by a saved `PinnedView`.
- **Live re-runs** — every card re-executes its SQL against DuckDB whenever the working dataset changes (filters, outliers, cross-filters, new file).
- **Card controls** — rename (click the title), reorder (▲ ▼), manual refresh (🔄), delete (✕), toggle raw SQL.
- **Global "Refresh all"** and an "+ Ask & Pin" shortcut that opens the AI panel.
- **Reactive pin store** — `pinned-views.ts` now emits a `dataviz:pinned-views-changed` event + honors the native `storage` event so multi-tab pins sync instantly.

## Files changed

| File | Change |
|---|---|
| `lib/dataviz-types.ts` | Added `'custom-views'` to `DashboardTab` + `DASHBOARD_TABS`. |
| `lib/pinned-views.ts` | Added `renameView`, `reorderView`, `subscribePinnedViews` + pub/sub. |
| `components/dataviz/TabsBar.tsx` | Added amber accent `#ff9a00` for the new tab + light-text handling. |
| `components/dataviz/Dashboard.tsx` | Routed `custom-views` to the new dashboard, passes `onOpenAi`. |
| `components/dataviz/AiSqlResult.tsx` | Exported `renderSqlChart` so the new tab can reuse the same chart renderer. |

## Files added

| File | Purpose |
|---|---|
| `components/dataviz/dashboards/CustomViewsDashboard.tsx` | The 10th tab — grid of pinned views with rename / reorder / refresh / delete. |

## Safety

Nothing changes on the data path. Cards call the existing `runSql` helper which already:

- Blocks any `DROP / DELETE / UPDATE / INSERT / ALTER / CREATE / TRUNCATE / ATTACH / COPY / PRAGMA / EXPORT / LOAD / INSTALL`.
- Enforces a 5-second query timeout.
- Allows only `SELECT` / `WITH` queries.

If a pinned view's SQL errors after a schema change, the card shows the error text in-place — the other cards keep working.
