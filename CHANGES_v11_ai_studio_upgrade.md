# v11 — AI Studio Dashboard Upgrade

Major rewrite of `components/dataviz/dashboards/AiStudioDashboard.tsx`.
**No other files were modified.** All existing aurora theme variables, API
contract (`POST /api/ai-studio`), and project structure are preserved.

---

## ✨ New Features

### 1. Multi-Conversation Sessions
- Every chat is now persisted to `localStorage` under `AI_STUDIO_SESSIONS_V2`.
- Sidebar drawer (📚 History button in the header) lists all conversations,
  newest first, with message count, last-updated timestamp, and source file.
- Switch, rename (✎) and delete (🗑️) conversations.
- New chats are auto-titled from the first user message (truncated to 48 chars).
- The active session id is also persisted (`AI_STUDIO_ACTIVE_SESSION_V2`) so
  the right conversation is restored on reload.

### 2. Stop Generation
- Long-running streaming responses can now be cancelled mid-flight via an
  `AbortController`. The send button transforms into a red ■ Stop button while
  streaming. Aborted placeholders are cleaned up automatically.

### 3. Per-Message Actions (hover toolbar)
Every message now exposes a hover/focus toolbar:
- **📋 Copy** — copy raw text to clipboard with toast feedback.
- **📌 Pin / Unpin** — pin standout AI insights; pinned messages get a
  visible border accent and survive in a dedicated drawer.
- **🔄 Regen** — regenerate any AI answer from its preceding user prompt
  (replays the question with the same mode).
- **✕ Delete** — remove a single message from the active conversation.

### 4. Pinned Insights Drawer
- 📌 Pinned button (visible whenever pins exist) opens a right-side drawer
  showing all pinned answers in markdown form. One-click un-pin from the drawer.

### 5. Voice Input
- 🎙️ button next to the composer uses the native Web Speech API
  (`SpeechRecognition` / `webkitSpeechRecognition`).
- Live interim transcripts populate the textarea; tap again to stop.
- Graceful fallback toast if the browser doesn't support it.

### 6. Conversation Export
- ⬇ Export dropdown offers:
  - **📄 Markdown** — full transcript with mode-aware section headings.
  - **🗂️ JSON** — raw session structure (great for re-import or audit).
- File name is derived from the conversation title.

### 7. In-Conversation Search
- New search input in the mode row (placeholder: "Search this conversation…").
- Filters visible bubbles in real time, with a `n/m match` count badge.
- `⌘K` / `Ctrl+K` focuses the search box from anywhere on the dashboard.

### 8. Smart Suggestions (Empty State)
- Empty conversations now show 4 dynamically generated prompts based on the
  actual columns of the loaded dataset (e.g. *"Which {category} has the
  highest total {metric}?"*). Falls back gracefully when columns are missing.

### 9. Streaming Cursor + Live Status Pill
- Animated `▏` blink cursor renders while a message streams.
- Header status pill flips from green "Gemini AI" to amber "Streaming…" while
  generation is active.

### 10. Scroll-to-Bottom Button
- A floating ↓ button appears whenever the user scrolls up during a long
  response. Auto-scroll resumes when the user returns near the bottom.

### 11. Session Stats Header
- Sub-title under "AI Studio" now shows live `N msgs · N words · 📌 N` for
  the active conversation, plus the session title (auto-renamed from first Q).

### 12. Keyboard Shortcuts
- `⌘K` / `Ctrl+K` → focus conversation search.
- `⌘/` / `Ctrl+/` → focus message composer.
- `Enter` to send, `Shift+Enter` for newline.

### 13. Toast Notifications
- Lightweight bottom-center toast confirms copy/save/export actions and
  surfaces voice-input errors without blocking the UI.

### 14. Polished Pro Tips
- Sidebar tips refreshed to highlight the new pin / voice / stop / regenerate
  superpowers.

---

## 🎨 UI Polish (same aurora theme)

- Per-message hover toolbar fades in only on hover/focus to keep the chat
  surface uncluttered.
- Pinned messages get a stronger accent border and shadow ring in their mode
  color, instantly visible at a glance.
- Active mode color is reused everywhere — composer ring, send button glow,
  scroll-to-bottom button, suggestion pills — for cohesive feedback.
- Composer adds a live character count and shortcut hint row.
- All new interactive elements expose `data-testid` attributes
  (`ai-studio-history-btn`, `ai-studio-stop-btn`, `msg-pin-…`, etc.) for
  reliable e2e testing.

---

## ⚙️ Technical Notes

- **No backend changes required.** The component still POSTs to
  `/api/ai-studio` with the same body (`prompt`, `apiKey`, `question`).
- The fetch call now passes `signal: AbortController.signal` so the browser
  closes the SSE stream cleanly when the user stops generation.
- All new data lives in `localStorage`. Storage keys:
  - `AI_STUDIO_SESSIONS_V2` — array of `AiSession`
  - `AI_STUDIO_ACTIVE_SESSION_V2` — id of last-active session
  - `GEMINI_API_KEY` — unchanged (existing key)
- Streaming buffer / followup parsing logic is preserved verbatim.
- Type-checked with `npx tsc --noEmit` — no new errors introduced
  (pre-existing `ChartFullscreen.tsx` errors are unrelated).

## ✅ Verification

- `npx tsc --noEmit` → 0 new errors.
- The component loads inside the existing `Dashboard.tsx` tab without any
  prop changes; usage in callers is identical to v10.
