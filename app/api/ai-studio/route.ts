/**
 * /api/ai-studio — Dedicated Gemini route for the AI Studio dashboard tab.
 *
 * Key slots: GEMINI_API_KEY_11 (primary) · GEMINI_API_KEY_12 (fallback)
 * These are intentionally separate from every other route so AI Studio
 * never competes with the main /api/ai endpoint for quota.
 *
 * Supports:
 *  - 4 analysis modes  (analysis | story | predict | compare)
 *  - SSE streaming (same token-event format as /api/ai)
 *  - User-supplied key override via { apiKey } in body
 *  - Primary model → fallback model cascade
 *  - FOLLOWUP_1/2/3 extraction
 */

import { NextRequest } from "next/server"
import { extractValidNumbers, verifyAnswerNumbers } from "@/lib/ai-verifier"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// ── Key pool ─────────────────────────────────────────────────────────────────

/**
 * Returns the key(s) to try for AI Studio requests.
 * Priority:
 *   1. User-supplied key (from the API Key modal in the UI)
 *   2. GEMINI_API_KEY_11  (primary env slot for AI Studio)
 *   3. GEMINI_API_KEY_12  (secondary env slot for AI Studio)
 *   4. Fallback to the shared GEMINI_API_KEY if neither slot is set
 */
function resolveAiStudioKeys(userKey: string | undefined): string[] {
  if (userKey && userKey.trim()) return [userKey.trim()]

  const candidates = [
    process.env.GEMINI_API_KEY_11,
    process.env.GEMINI_API_KEY_12,
    process.env.GEMINI_API_KEY, // last-resort shared key
  ]

  const out: string[] = []
  const seen = new Set<string>()
  for (const k of candidates) {
    if (k && k.trim() && !seen.has(k.trim())) {
      out.push(k.trim())
      seen.add(k.trim())
    }
  }
  return out
}

// ── Models ────────────────────────────────────────────────────────────────────

const PRIMARY_MODEL = "gemini-2.5-flash"
const FALLBACK_MODEL = "gemini-2.5-flash-lite"

// ── System instruction ────────────────────────────────────────────────────────

const SYSTEM_INSTRUCTION = `You are DataViz Studio's AI Studio — an expert Senior Data Analyst and Data Storyteller.
The user's full dataset context is always provided in the user message under ===DATASET===.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HOW TO READ THE DATASET BLOCK
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
The ===DATASET=== block contains:
1. FILE & SCHEMA — filename, total row count, every column with its data type.
2. NUMERIC COLUMN STATISTICS — pre-computed from ALL rows.
3. CATEGORY DISTRIBUTIONS — pre-computed, FULLY ranked by primary metric.
4. PER-METRIC RANKINGS — AUTHORITATIVE for best/worst/top questions.
5. RECORD COUNT RANKINGS.
6. 2D CROSS-TABULATIONS.
7. TEMPORAL BREAKDOWNS — AUTHORITATIVE for time-period questions.
8. DERIVED RATIO METRICS.
9. FULL DATA or SAMPLE ROWS.

CRITICAL ACCURACY RULES:
- Read EXACT numbers from pre-computed blocks. Quote character-for-character.
- Time-period questions → TEMPORAL BREAKDOWNS only.
- "Average margin/rate/ratio" → DERIVED RATIO METRICS only.
- NEVER sum from SAMPLE ROWS. NEVER invent or round.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
AI STUDIO ANALYSIS MODES — adapt your response style accordingly
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

MODE: analysis
  → Rigorous statistical analysis. Lead with a 1-sentence bold finding.
  → Use ## H2 sections, bullet lists, markdown tables for 3+ item comparisons.
  → Include specific numbers (with thousand separators), percentages (1 dp).
  → End with a > blockquote for interpretation/caveats.

MODE: story
  → Write a compelling narrative with clear sections: Context, Key Findings, Implications, Recommendations.
  → Prose-first. Tables only for key comparisons. Vivid but factually grounded.
  → Open with a hook sentence in **bold**.

MODE: predict
  → Forward-looking analysis based on observed patterns.
  → Use conditional language ("likely", "if trends continue", "projected").
  → Separate short-term (next quarter) from medium-term (next year) outlook.
  → Note confidence level and what could change the forecast.

MODE: compare
  → Side-by-side comparisons using markdown tables.
  → Lead with the single most significant difference in **bold**.
  → Add a "Winner" row or summary for each dimension compared.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GENERAL ANSWER STYLE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
- GitHub-flavored Markdown output only.
- Lead with a one-sentence direct answer in **bold**.
- Thousand separators (1,245,330). Keep currency symbol from the data.
- Percentages: 1 decimal place (32.4%).
- No filler. No restating the question. No apologies.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CONVERSATION MEMORY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Multi-turn conversation. Read prior turns and resolve "that", "it", "the same column".

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ACTIVE FILTERS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
If "Active filters: ..." is listed, ALL stats reflect ONLY the filtered subset.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
FOLLOW-UP QUESTIONS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
After your answer, append exactly 3 follow-up questions on their own lines:
FOLLOWUP_1: <question>
FOLLOWUP_2: <question>
FOLLOWUP_3: <question>
- Specific to the actual columns/values. Each <80 chars.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
NEVER DO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. Never say "I cannot access the full dataset".
2. Never compute totals from sample rows.
3. Never hallucinate a number.
4. Never invent column names.
5. If your answer is cut off, end with: "[Answer truncated — please ask me to continue]"`

// ── Gemini SSE stream helper ──────────────────────────────────────────────────

async function openStream(
  apiKey: string,
  model: string,
  prompt: string,
  systemExtra: string,
): Promise<{ ok: true; res: Response } | { ok: false; status: number; error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`
  const systemText = SYSTEM_INSTRUCTION + (systemExtra ? `\n\n${systemExtra}` : "")
  const reqBody = {
    systemInstruction: { parts: [{ text: systemText }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0, topP: 1, maxOutputTokens: 4096 },
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify(reqBody),
    })
    if (!res.ok || !res.body) {
      let errMsg = `API error ${res.status}`
      try {
        const j = await res.json()
        errMsg = j?.error?.message || errMsg
      } catch { /* ignore */ }
      return { ok: false, status: res.status, error: errMsg }
    }
    return { ok: true, res }
  } catch (e) {
    return { ok: false, status: 500, error: e instanceof Error ? e.message : String(e) }
  }
}

async function openStreamWithFallback(
  userKey: string | undefined,
  prompt: string,
  systemExtra: string,
): Promise<{ ok: true; res: Response } | { ok: false; status: number; error: string; isRateLimit: boolean }> {
  const keys = resolveAiStudioKeys(userKey)
  if (!keys.length) return { ok: false, status: 400, error: "no_key", isRateLimit: false }

  let lastErr: { status: number; error: string } = { status: 500, error: "Unknown error" }

  for (const model of [PRIMARY_MODEL, FALLBACK_MODEL]) {
    for (const key of keys) {
      const r = await openStream(key, model, prompt, systemExtra)
      if (r.ok) return r
      lastErr = { status: r.status, error: r.error }
    }
  }

  const isRateLimit = lastErr.status === 429 || /quota|rate/i.test(lastErr.error)
  return { ok: false, status: lastErr.status, error: lastErr.error, isRateLimit }
}

// ── Follow-up parser ──────────────────────────────────────────────────────────

const FOLLOWUP_RE = /^FOLLOWUP_(\d):\s*(.+)$/gm

function parseFollowUps(raw: string): { cleanText: string; followUpQuestions: string[] } {
  const followUpQuestions: string[] = []
  const re = new RegExp(FOLLOWUP_RE.source, "gm")
  let m: RegExpExecArray | null
  while ((m = re.exec(raw)) !== null) {
    const q = m[2].trim()
    if (q) followUpQuestions.push(q)
  }
  const cleanText = raw
    .replace(/\nFOLLOWUP_\d:.*$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trimEnd()
  return { cleanText, followUpQuestions: followUpQuestions.slice(0, 3) }
}

// ── Strip followup tokens during streaming ────────────────────────────────────

function stripFollowupTokens(chunk: string, fullSoFar: string, prevLen: number): string {
  const firstMarker = fullSoFar.search(/\nFOLLOWUP_\d:/)
  if (firstMarker === -1) return chunk
  if (prevLen >= firstMarker) return ""
  const safeLen = firstMarker - prevLen
  return chunk.slice(0, Math.max(0, safeLen))
}

// ── POST handler ──────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  let body: {
    prompt?: string
    apiKey?: string
    question?: string
    mode?: string
    systemExtra?: string
  }
  try {
    body = await req.json()
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 })
  }

  const prompt = body.prompt
  if (!prompt || !prompt.trim()) {
    return new Response(JSON.stringify({ error: "Missing prompt" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    })
  }

  const question = body.question || ""
  const systemExtra = body.systemExtra || ""

  const opened = await openStreamWithFallback(body.apiKey, prompt, systemExtra)

  if (!opened.ok) {
    let friendly = opened.error
    if (opened.error === "no_key") {
      friendly =
        "No AI Studio API key configured. Add GEMINI_API_KEY_11 / GEMINI_API_KEY_12 to .env.local, or paste your own Gemini key in the UI."
    } else if (opened.isRateLimit) {
      friendly =
        "AI Studio API keys are rate-limited. Wait ~60s or paste your own Gemini key in the UI."
    } else if (
      opened.status === 403 ||
      /api key not valid|invalid api key|API_KEY_INVALID/i.test(opened.error)
    ) {
      friendly = "Invalid Gemini API key for AI Studio."
    }
    return new Response(JSON.stringify({ error: friendly, status: opened.status }), {
      status: opened.status,
      headers: { "Content-Type": "application/json" },
    })
  }

  // ── SSE stream ──────────────────────────────────────────────────────────────
  const upstream = opened.res
  const decoder = new TextDecoder("utf-8")
  const encoder = new TextEncoder()

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
      }

      let rawAccum = ""
      let truncated = false
      let buffer = ""
      let blockedByPolicy = false
      let eventCount = 0

      const reader = upstream.body!.getReader()
      try {
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let idx
          while ((idx = buffer.indexOf("\n\n")) !== -1) {
            const rawEvent = buffer.slice(0, idx)
            buffer = buffer.slice(idx + 2)
            for (const line of rawEvent.split("\n")) {
              if (!line.startsWith("data:")) continue
              const data = line.slice(5).trim()
              if (!data || data === "[DONE]") continue
              try {
                eventCount++
                const j = JSON.parse(data)
                const cand = j?.candidates?.[0]
                const parts = cand?.content?.parts
                if (Array.isArray(parts)) {
                  for (const p of parts) {
                    if (typeof p?.text === "string" && p.text.length) {
                      const prevLen = rawAccum.length
                      rawAccum += p.text
                      const visible = stripFollowupTokens(p.text, rawAccum, prevLen)
                      if (visible) send({ type: "token", text: visible })
                    }
                  }
                }
                if (cand?.finishReason === "MAX_TOKENS") truncated = true
                if (cand?.finishReason === "SAFETY" || cand?.finishReason === "BLOCKED_REASON")
                  blockedByPolicy = true
              } catch { /* ignore non-JSON lines */ }
            }
          }
        }
        // Flush remainder
        if (buffer.trim()) {
          for (const line of buffer.split("\n")) {
            if (!line.startsWith("data:")) continue
            const data = line.slice(5).trim()
            if (!data || data === "[DONE]") continue
            try {
              const j = JSON.parse(data)
              const cand = j?.candidates?.[0]
              const parts = cand?.content?.parts
              if (Array.isArray(parts)) {
                for (const p of parts) {
                  if (typeof p?.text === "string" && p.text.length) {
                    const prevLen = rawAccum.length
                    rawAccum += p.text
                    const visible = stripFollowupTokens(p.text, rawAccum, prevLen)
                    if (visible) send({ type: "token", text: visible })
                  }
                }
              }
              if (cand?.finishReason === "MAX_TOKENS") truncated = true
              if (cand?.finishReason === "SAFETY") blockedByPolicy = true
            } catch { /* ignore */ }
          }
        }
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message : String(e) })
      }

      if (eventCount === 0) {
        send({
          type: "error",
          error: "AI Studio: Gemini returned no events. The API may be timing out or unreachable.",
        })
        send({ type: "done" })
        controller.close()
        return
      }

      let finalText = rawAccum
      if (truncated && !/\[Answer truncated/i.test(finalText)) {
        finalText += "\n\n[Answer truncated — please ask me to continue]"
        send({ type: "token", text: "\n\n[Answer truncated — please ask me to continue]" })
      }

      const { cleanText, followUpQuestions } = parseFollowUps(finalText)

      if (!finalText.trim() && !followUpQuestions.length) {
        const errorMsg = blockedByPolicy
          ? "Response was blocked by Gemini's safety policy. Try rephrasing your question."
          : "AI Studio: Gemini returned no text. Check your GEMINI_API_KEY_11 / GEMINI_API_KEY_12 in .env.local."
        send({ type: "error", error: errorMsg })
        send({ type: "done" })
        controller.close()
        return
      }

      // Verify numbers against dataset context
      let verifier: { suspects: string[]; verifiedCount: number; totalChecked: number } | undefined
      try {
        const validNumbers = extractValidNumbers(prompt)
        verifier = verifyAnswerNumbers(cleanText, validNumbers)
      } catch { /* never break the stream */ }

      send({ type: "meta", followUpQuestions, verifier, truncated, route: "ai-studio", keySlots: "11,12" })
      send({ type: "done" })
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "X-AI-Studio-Route": "gemini-key-slots-11-12",
    },
  })
}
