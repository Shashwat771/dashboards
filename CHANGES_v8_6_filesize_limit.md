# DataViz Studio v8.6 — File Size Limit Increased

## Change
Increased the file upload size limit from **5 MB → 50 MB**.

## Files Modified
- `lib/dataviz-store.tsx` (inside `loadFile()`):
  - `if (sizeMB > 5)` → `if (sizeMB > 50)`
  - Error message updated to reflect the new 50 MB limit.

## Why
The previous 5 MB cap was too restrictive for moderate CSV/Excel files
(common business datasets routinely run 10–30 MB). 50 MB covers the vast
majority of real-world use cases without requiring any other code changes.

## What was NOT changed (deferred ideas)
The original feature request listed 5 possible improvements. Per user choice
("just the quick fix"), only the limit bump was applied. The following remain
available as future enhancements:
1. Chunked CSV streaming via PapaParse `worker: true`
2. Excel row cap via `sheetRows` option
3. Progress % callback wired into the loading UI
4. `NEXT_PUBLIC_MAX_FILE_MB` env-driven limit

No other behavior, dependencies, or APIs were touched.
