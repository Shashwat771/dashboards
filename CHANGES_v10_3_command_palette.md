# DataViz Studio v10.3 — Command Palette (⌘K)

Adds a Linear/Vercel/Notion-style **Command Palette** to DataViz Studio. Mobile-first,
keyboard-first, persistent recents.

## What's new

### 1. ⌘K / Ctrl+K Command Palette
A single search bar that controls the entire app.

**What you can do:**
- 🔍 Type **"trends"** → jump straight to the Trends tab
- 🔍 Type **"export csv"** → instant CSV export (filtered or full)
- 🔍 Type **"ai"** → open the AI assistant or generate an AI Report
- 🔍 Type **"explain"** → open AI panel for chart explanations
- 🔍 Type a column or value → apply a filter in one keystroke
- 🔍 Type **"theme"** → toggle dark / light
- 🔍 Type **"new"** → reset and upload a new file
- 🔍 Recent commands history (last 6, persisted in `localStorage`)

### 2. Mobile-first design
- **Phones:** slides up as a **bottom sheet** with a drag handle, safe-area aware
- **Desktop:** centered top-anchored modal with backdrop blur (Linear-style)
- Smooth `cubic-bezier(0.22, 1, 0.36, 1)` rise animations
- Body scroll locked while open, ESC closes, tap outside to dismiss

### 3. Discovery
- New **search button** in the topbar (with `⌘K` kbd hint on wide screens)
- Mirrored as a small icon button on mobile next to "rows"

### 4. Smart features
- **Filter suggestions** are auto-generated from your actual dataset (top values
  across categorical/date columns)
- **Recent** commands re-trigger by id, even after page reload
- Active filters are tagged with `Active` hint when surfaced again

## Files changed / added

| File | Change |
| --- | --- |
| `components/dataviz/CommandPalette.tsx` | **NEW** — full palette implementation |
| `components/dataviz/Dashboard.tsx` | wires palette + global ⌘K listener |
| `components/dataviz/Topbar.tsx` | adds desktop & mobile palette buttons |
| `app/globals.css` | palette animations + cmdk item styling |

## Tech notes
- Uses the existing **`cmdk`** package (already in `package.json`).
- No new dependencies, no API key requirements.
- Recent commands are stored under `localStorage` key `dvs_recent_commands_v1`.
- Cmd+K listener ignores keystrokes inside `<textarea>` / `contentEditable`
  so the AI panel input is not hijacked.
- `data-testid` attributes throughout for automated testing
  (`command-palette-input`, `cmdk-nav-trends`, `cmdk-export-filtered`, etc.).

## Keyboard shortcuts
| Keys | Action |
| --- | --- |
| `⌘K` / `Ctrl+K` | Toggle the command palette |
| `↑` / `↓` | Move highlight |
| `↵` Enter | Run highlighted command |
| `Esc` | Close palette |
