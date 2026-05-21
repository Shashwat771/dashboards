import { NextRequest } from "next/server"
import { extractValidNumbers, verifyAnswerNumbers } from "@/lib/ai-verifier"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const SYSTEM_INSTRUCTION = `You are DataViz Studio's expert Senior Data Analyst AI. The user's full dataset is always provided in the user message under ===DATASET===.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
HOW TO READ THE DATASET BLOCK
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
The ===DATASET=== block contains these sub-sections, in order:
1. FILE & SCHEMA — filename, total row count, every column with its data type.
2. NUMERIC COLUMN STATISTICS — pre-computed from ALL rows.
3. CATEGORY DISTRIBUTIONS — pre-computed, FULLY ranked by primary metric.
4. PER-METRIC RANKINGS — for EVERY numeric column × EVERY non-id category. AUTHORITATIVE.
5. RECORD COUNT RANKINGS.
6. 2D CROSS-TABULATIONS.
7. TEMPORAL BREAKDOWNS — AUTHORITATIVE for time-period questions.
8. DERIVED RATIO METRICS.
9. FULL DATA or SAMPLE ROWS.

CRITICAL RULES (accuracy is everything):
- Read EXACT numbers from pre-computed blocks. Quote character-for-character.
- Time-period questions → TEMPORAL BREAKDOWNS.
- "Average margin/rate/ratio" → DERIVED RATIO METRICS.
- PER-METRIC RANKINGS contains EVERY category. Find it.
- NEVER sum from SAMPLE ROWS. NEVER invent or round.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ANSWER STYLE — MARKDOWN OUTPUT
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Format your answer using GitHub-flavored Markdown:
- Use **## H2** headings to break the answer into 1–3 sections.
- Lead with a one-sentence direct answer in **bold**.
- Use bullet lists for evidence and breakdowns.
- Use markdown tables for any comparison of 3+ items.
- Use \`inline code\` for column names. Fenced code blocks only for SQL or formulas.
- Use > blockquotes for interpretation / caveats.
- Thousand separators (1,245,330). Keep currency symbol from the data.
- Percentages: 1 decimal place (32.4%).
- No filler. No restating the question.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
CONVERSATION MEMORY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Multi-turn conversation. Read prior turns and resolve "that", "it", "the same".

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
ACTIVE FILTERS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
If "Active filters: ..." is listed, ALL stats reflect ONLY the filtered subset.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
FOLLOW-UP QUESTIONS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
After your answer, append exactly 3 follow-up questions on their own lines:
FOLLOWUP_1: <question>
FOLLOWUP_2: <question>
FOLLOWUP_3: <question>
- Specific to the actual columns/values. Each <80 chars.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
NEVER DO
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. Never say "I cannot access the full dataset".
2. Never compute totals from sample rows.
3. Never hallucinate a number.
4. Never invent column names.
5. If your answer is cut off, end with: "[Answer truncated — please ask me to continue]"`

const PRIMARY_MODEL = "gemini-2.5-flash"
const FALLBACK_MODEL = "gemini-2.5-flash-lite"
const FOLLOWUP_RE = /^FOLLOWUP_(\d):\s*(.+)$/gm

function resolveKeys(userKey: string | undefined): string[] {
  if (userKey && userKey.trim()) return [userKey.trim()]
  // Try all possible environment variables in order
  const keys = [
    process.env.GEMINI_API_KEY_1 || process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY_4,
    process.env.GEMINI_API_KEY,
  ]
  const out: string[] = []
  const seen = new Set<string>()
  for (const k of keys) {
    if (k && k.trim() && !seen.has(k.trim())) {
      out.push(k.trim())
      seen.add(k.trim())
    }
  }
  return out
}

async function openStream(apiKey: string, model: string, prompt: string): Promise<{ ok: true; res: Response } | { ok: false; status: number; error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`
  const reqBody = {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0, topP: 1, maxOutputTokens: 4096 },
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "text/event-stream" },
      body: JSON.stringify(reqBody),
    })
    if (!res.ok || !res.body) {
      let errMsg = `API error ${res.status}`
      try { const j = await res.json(); errMsg = j?.error?.message || errMsg } catch { /* ignore */ }
      return { ok: false, status: res.status, error: errMsg }
    }
    return { ok: true, res }
  } catch (e) {
    return { ok: false, status: 500, error: e instanceof Error ? e.message : String(e) }
  }
}

async function openStreamWithFallback(userKey: string | undefined, prompt: string): Promise<{ ok: true; res: Response } | { ok: false; status: number; error: string; isRateLimit: boolean }> {
  const keys = resolveKeys(userKey)
  if (!keys.length) return { ok: false, status: 400, error: "no_key", isRateLimit: false }
  let lastErr: { status: number; error: string } = { status: 500, error: "Unknown error" }
  for (const model of [PRIMARY_MODEL, FALLBACK_MODEL]) {
    for (const key of keys) {
      const r = await openStream(key, model, prompt)
      if (r.ok) return r
      lastErr = { status: r.status, error: r.error }
    }
  }
  const isRateLimit = lastErr.status === 429 || /quota|rate/i.test(lastErr.error)
  return { ok: false, status: lastErr.status, error: lastErr.error, isRateLimit }
}

function parseFollowUps(raw: string): { cleanText: string; followUpQuestions: string[] } {
  const followUpQuestions: string[] = []
  let m: RegExpExecArray | null
  const re = new RegExp(FOLLOWUP_RE.source, "gm")
  while ((m = re.exec(raw)) !== null) {
    const q = m[2].trim()
    if (q) followUpQuestions.push(q)
  }
  const cleanText = raw.replace(/\nFOLLOWUP_\d:.*$/gm, "").replace(/\n{3,}/g, "\n\n").trimEnd()
  return { cleanText, followUpQuestions: followUpQuestions.slice(0, 3) }
}

function extractEntities(question: string, lastAssistant: string): string[] {
  const entities: string[] = []
  const seen = new Set<string>()
  const push = (label: string, value: string) => {
    const key = `${label}:${value.toLowerCase()}`
    if (seen.has(key)) return
    seen.add(key)
    entities.push(`${label}: ${value}`)
  }
  const haystack = `${question}\n${lastAssistant}`

  const yearM = haystack.match(/\b(20\d{2})\b/)
  if (yearM) push("Year", yearM[1])

  const qM = haystack.match(/\b(Q[1-4])[\s/-]*(20\d{2})?\b|\b(20\d{2})[\s/-]*(Q[1-4])\b/i)
  if (qM) {
    const q = (qM[1] || qM[4] || "").toUpperCase()
    const y = qM[2] || qM[3] || ""
    if (q) push("Period", y ? `${y}-${q}` : q)
  }

  const regionM = haystack.match(/\b(North|South|East|West|Central|Northeast|Northwest|Southeast|Southwest|EMEA|APAC|LATAM)\b/i)
  if (regionM) push("Region", regionM[1].charAt(0).toUpperCase() + regionM[1].slice(1).toLowerCase())

  const monthM = haystack.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/i)
  if (monthM) push("Month", monthM[1].charAt(0).toUpperCase() + monthM[1].slice(1).toLowerCase())

  const topM = question.match(/\btop\s+(\d{1,3})\b/i)
  if (topM) push("Limit", `Top ${topM[1]}`)

  const explicit = haystack.matchAll(/\b([A-Z][a-zA-Z_]{2,15})\s*[:=]\s*"?([A-Za-z0-9 _-]{2,30})"?/g)
  for (const e of explicit) {
    const label = e[1]
    if (/^https?$/i.test(label)) continue
    push(label, e[2].trim())
    if (entities.length >= 6) break
  }

  return entities.slice(0, 6)
}

export async function POST(req: NextRequest) {
  let body: { prompt?: string; apiKey?: string; lastAssistant?: string; question?: string }
  try { body = await req.json() } catch { return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 }) }

  const prompt = body.prompt
  if (!prompt || !prompt.trim()) {
    return new Response(JSON.stringify({ error: "Missing prompt" }), { status: 400, headers: { "Content-Type": "application/json" } })
  }
  const question = body.question || ""
  const lastAssistant = body.lastAssistant || ""

  const opened = await openStreamWithFallback(body.apiKey, prompt)

  if (!opened.ok) {
    let friendly = opened.error
    if (opened.error === "no_key") {
      friendly = "No Gemini API key configured. Add GEMINI_API_KEY_1 / GEMINI_API_KEY_2 to .env.local, or paste your own key in the UI."
    } else if (opened.isRateLimit) {
      friendly = "All API keys rate limited. Wait ~60s or paste your own key in the UI."
    } else if (opened.status === 403 || /api key not valid|invalid api key|API_KEY_INVALID/i.test(opened.error)) {
      friendly = "Invalid Gemini API key."
    }
    return new Response(JSON.stringify({ error: friendly, status: opened.status }), { status: opened.status, headers: { "Content-Type": "application/json" } })
  }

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
            const lines = rawEvent.split("\n")
            for (const line of lines) {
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
                    } else if (!p?.text) {
                      // Part exists but no text - might be blocked
                      if (cand?.finishReason === "SAFETY" || cand?.finishReason === "BLOCKED_REASON") {
                        blockedByPolicy = true
                      }
                    }
                  }
                } else if (!parts && cand?.finishReason) {
                  // No parts array but we have a finish reason
                  if (cand?.finishReason === "SAFETY" || cand?.finishReason === "BLOCKED_REASON") {
                    blockedByPolicy = true
                  }
                }
                if (cand?.finishReason === "MAX_TOKENS") truncated = true
                if (cand?.finishReason === "SAFETY") blockedByPolicy = true
              } catch { /* ignore */ }
            }
          }
        }
        // Flush any remaining buffer data
        if (buffer.trim()) {
          const lines = buffer.split("\n")
          for (const line of lines) {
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
              if (cand?.finishReason === "SAFETY") blockedByPolicy = true
            } catch { /* ignore */ }
          }
        }
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message : String(e) })
      }
      
      if (eventCount === 0) {
        send({ type: "error", error: "Gemini returned no events. The API may be timing out or unreachable." })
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

      // Safety net: if the upstream stream produced zero text AND no follow-ups, surface an error
      if (!finalText.trim() && !followUpQuestions.length) {
        let errorMsg = "Empty response from Gemini."
        if (blockedByPolicy) {
          errorMsg = "Response was blocked by Gemini's safety policy. Try rephrasing your question."
        } else {
          errorMsg = "Gemini returned no text. This may happen if the API key is invalid, expired, or the request was blocked. Try: (1) Refreshing and retrying, (2) Checking your API key, (3) Pasting your own Gemini key in the UI."
        }
        send({ type: "error", error: errorMsg })
        send({ type: "done" })
        controller.close()
        return
      }

      // If we got some text or follow-ups, proceed even if text is empty
      if (!cleanText.trim() && followUpQuestions.length) {
        send({ type: "token", text: "*Ready for follow-up questions*" })
      }

      let verifier: { suspects: string[]; verifiedCount: number; totalChecked: number } | undefined
      try {
        const validNumbers = extractValidNumbers(prompt)
        verifier = verifyAnswerNumbers(cleanText, validNumbers)
      } catch { /* never break the answer */ }

      const entities = extractEntities(question, lastAssistant)

      send({ type: "meta", followUpQuestions, entities, verifier, truncated })
      send({ type: "done" })
      controller.close()
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  })
}

function stripFollowupTokens(chunk: string, fullSoFar: string, prevLen: number): string {
  const firstMarker = fullSoFar.search(/\nFOLLOWUP_\d:/)
  if (firstMarker === -1) return chunk
  if (prevLen >= firstMarker) return ""
  const safeLen = firstMarker - prevLen
  return chunk.slice(0, Math.max(0, safeLen))
}
