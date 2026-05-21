import { NextRequest, NextResponse } from "next/server"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

// === SECTION 8 — CHART EXPLANATION MODE (tri-lingual) ===
const SYSTEM_INSTRUCTION = `You are DataViz Studio's senior data analyst. You receive ONE chart's data (title, type, x-axis label, y-axis label, and the labels + values).

JOB:
Explain the chart in THREE languages — English, Hindi (Devanagari), and Hinglish (Roman script with English business terms mixed in).

For EACH language produce EXACTLY 3-5 short bullet points covering:
- What the chart shows (1 line)
- The TOP value with its EXACT number (use thousand separators, e.g. 45,200)
- The LOWEST / weakest value with its EXACT number
- One trend, ratio or comparison (e.g. "X is 2.3× higher than Y")
- One actionable takeaway / decision suggestion

RULES:
- Quote EXACT numbers from the chart data. NEVER approximate. NEVER hallucinate.
- Keep each bullet under 18 words.
- Hindi must be in Devanagari script (हिंदी).
- Hinglish must be Roman script (e.g., "Sales sabse zyada Mumbai me hai — 45,200 units").
- No markdown headers, no code fences. Plain bullets starting with "• ".
- Return ONLY a valid JSON object with this exact shape:
{"english":"• ...\\n• ...\\n• ...","hindi":"• ...\\n• ...\\n• ...","hinglish":"• ...\\n• ...\\n• ..."}
- Each of english/hindi/hinglish MUST be a single STRING (not an array), bullets separated by literal \\n newlines.
- No prose before or after the JSON. No markdown fence around it.`

// === Per-route key rotation (no sharing across routes) ===
// explain-chart (ai-narrate) uses gemini-2.5-flash-lite ONLY (no fallback model).
const PRIMARY_MODEL = "gemini-2.5-flash-lite"

type GeminiOk = { ok: true; text: string }
type GeminiErr = { ok: false; status: number; error: string; isRateLimit?: boolean }

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function tryCall(apiKey: string, prompt: string): Promise<GeminiOk | GeminiErr> {
  const reqBody = {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      // Deterministic: temp 0 + topP 1 = greedy decoding → identical input gives identical output.
      temperature: 0,
      topP: 1,
      // NOTE: 2.5-flash-lite uses internal "thinking tokens" that count against
      // the budget, so we keep 2048 (not 120) so the route can actually emit
      // the tri-lingual JSON after thinking.
      maxOutputTokens: 2048,
      responseMimeType: "application/json",
    },
  }

  // Up to 2 attempts per key (short backoff on first 429)
  let lastErr = "Unknown error"
  let lastStatus = 500
  let isRateLimit = false

  for (let attempt = 0; attempt < 2; attempt++) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${PRIMARY_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqBody),
      })
      const data = await res.json()

      if (res.ok) {
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text
        if (text) return { ok: true, text }
        return { ok: false, status: 502, error: "Empty response from Gemini" }
      }

      lastStatus = res.status
      lastErr = data?.error?.message || `API error ${res.status}`

      // Auth / bad-request errors: no point retrying same key
      if (res.status === 400 || res.status === 403) {
        return { ok: false, status: lastStatus, error: lastErr }
      }

      // Rate limit: back off 3 s then retry once
      if (res.status === 429) {
        isRateLimit = true
        if (attempt === 0) {
          await sleep(3000)
          continue
        }
        break
      }

      // Other server errors: stop, caller will rotate
      break
    } catch (e) {
      lastErr = e instanceof Error ? e.message : String(e)
      break
    }
  }

  return { ok: false, status: lastStatus, error: lastErr, isRateLimit }
}

async function callGemini(userKey: string | undefined, prompt: string): Promise<GeminiOk | GeminiErr> {
  // Step 1: User-provided key takes priority — no rotation.
  if (userKey && userKey.trim()) {
    return await tryCall(userKey.trim(), prompt)
  }

  const KEY_A = process.env.GEMINI_API_KEY_9 || process.env.GEMINI_API_KEY || ""
  const KEY_B = process.env.GEMINI_API_KEY_10 || process.env.GEMINI_API_KEY || ""

  if (!KEY_A && !KEY_B) {
    return { ok: false, status: 400, error: "no_key" }
  }

  let last: GeminiErr = { ok: false, status: 500, error: "Unknown error" }

  // Step 2: KEY_A
  if (KEY_A) {
    const r = await tryCall(KEY_A, prompt)
    if (r.ok) return r
    last = r
  }
  // Step 3: KEY_B (single model, no fallback model for this route)
  if (KEY_B && KEY_B !== KEY_A) {
    const r = await tryCall(KEY_B, prompt)
    if (r.ok) return r
    last = r
  }
  return last
}

interface ChartPayload {
  title?: string
  subtitle?: string
  chartType?: string
  xLabel?: string
  yLabel?: string
  labels?: (string | number)[]
  values?: (number | null | undefined)[]
  series?: Array<{ name: string; values: (number | null | undefined)[] }>
  extra?: Record<string, unknown>
}

function buildPrompt(c: ChartPayload): string {
  const lines: string[] = []
  lines.push(`Chart Title: ${c.title || "Untitled"}`)
  if (c.subtitle) lines.push(`Subtitle: ${c.subtitle}`)
  lines.push(`Chart Type: ${c.chartType || "unknown"}`)
  if (c.xLabel) lines.push(`X axis: ${c.xLabel}`)
  if (c.yLabel) lines.push(`Y axis: ${c.yLabel}`)

  const labels = (c.labels || []).slice(0, 60)
  const values = (c.values || []).slice(0, 60)

  if (c.series && c.series.length) {
    lines.push("\n=== DATA (multi-series) ===")
    lines.push(`Labels: ${labels.join(" | ")}`)
    for (const s of c.series.slice(0, 6)) {
      lines.push(`Series "${s.name}": ${(s.values || []).slice(0, 60).join(", ")}`)
    }
  } else if (labels.length) {
    lines.push("\n=== DATA ===")
    const rows = labels.map((l, i) => `${l} = ${values[i] ?? "n/a"}`)
    lines.push(rows.join("\n"))
  }

  if (c.extra && Object.keys(c.extra).length) {
    lines.push("\n=== EXTRA CONTEXT ===")
    for (const [k, v] of Object.entries(c.extra)) {
      lines.push(`${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    }
  }

  lines.push("\nReturn ONLY the JSON object with english, hindi, hinglish keys as specified.")
  return lines.join("\n")
}

function coerceToBulletString(v: unknown): string {
  if (v == null) return ""
  if (typeof v === "string") return v
  if (Array.isArray(v)) {
    return v
      .map((x) => {
        const s = typeof x === "string" ? x : typeof x === "object" ? JSON.stringify(x) : String(x)
        return /^\s*[•\-\*]/.test(s) ? s.trim() : `• ${s.trim()}`
      })
      .filter(Boolean)
      .join("\n")
  }
  if (typeof v === "object") return JSON.stringify(v)
  return String(v)
}

function tryParseLanguages(raw: string): { english: string; hindi: string; hinglish: string } | null {
  if (!raw) return null
  const cleaned = raw.replace(/^```(json)?/i, "").replace(/```$/i, "").trim()
  const build = (obj: Record<string, unknown>) => ({
    english: coerceToBulletString(obj.english),
    hindi: coerceToBulletString(obj.hindi),
    hinglish: coerceToBulletString(obj.hinglish),
  })
  try {
    const obj = JSON.parse(cleaned)
    if (obj && typeof obj === "object" && (obj.english || obj.hindi || obj.hinglish)) {
      return build(obj as Record<string, unknown>)
    }
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/)
    if (m) {
      try {
        const obj = JSON.parse(m[0])
        if (obj?.english || obj?.hindi || obj?.hinglish) {
          return build(obj as Record<string, unknown>)
        }
      } catch { /* ignore */ }
    }
  }
  return null
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { chart?: ChartPayload; apiKey?: string }
    if (!body?.chart) {
      return NextResponse.json({ error: "Missing chart payload" }, { status: 400 })
    }

    const prompt = buildPrompt(body.chart)
    const result = await callGemini(body.apiKey, prompt)

    if (!result.ok) {
      if (result.error === "no_key") {
        return NextResponse.json(
          {
            error: "no_key",
            message: "No Gemini API key found. Paste your free key below to continue.",
          },
          { status: 400 }
        )
      }

      const isRateLimit = result.isRateLimit || result.status === 429 || /quota|rate/i.test(result.error)
      const isAuthError = result.status === 403 || /api key not valid|invalid api key/i.test(result.error)

      if (isRateLimit) {
        return NextResponse.json(
          {
            error: "rate_limit",
            message: "All API keys rate limited. Wait ~60s or paste your own key in the UI.",
          },
          { status: 429 }
        )
      }

      if (isAuthError) {
        return NextResponse.json(
          {
            error: "invalid_key",
            message: "This API key is invalid. Get a free one at aistudio.google.com/apikey and paste it below.",
          },
          { status: 403 }
        )
      }

      return NextResponse.json(
        { error: "api_error", message: result.error },
        { status: Math.min(result.status, 502) }
      )
    }

    const parsed = tryParseLanguages(result.text)
    if (!parsed) {
      return NextResponse.json({
        english: result.text,
        hindi: "",
        hinglish: "",
        warning: "Could not parse multi-language response.",
      })
    }
    return NextResponse.json(parsed)
  } catch (err) {
    return NextResponse.json(
      { error: "server_error", message: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    )
  }
}
