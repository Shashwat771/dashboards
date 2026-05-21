import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Gemini ONLY rewrites the headline + evidence. Never produces numbers.
const SYSTEM = `You rewrite raw data findings into punchy, human, dashboard-ready copy.

RULES (non-negotiable):
- DO NOT invent or change numbers. Use the exact value labels (e.g. "+34%", "5.2×", "$1.2M") given in each fact.
- Each "headline" must be ≤ 9 words, decisive, no fluff, no period at the end.
- Each "evidence" must be ≤ 18 words, plain language, must reference the value label or context provided.
- No markdown. No bold. No emoji in the text (an emoji is added separately).
- Keep column / category names exactly as given.
- Output strictly the JSON shape requested.`

// === Per-route key rotation (no sharing across routes) ===
// auto-insights uses gemini-2.5-flash-lite ONLY (no fallback model).
const PRIMARY_MODEL = 'gemini-2.5-flash-lite'

type TryOk = { ok: true; text: string }
type TryErr = { ok: false; status: number; error: string; isRateLimit: boolean }

async function tryCall(apiKey: string, prompt: string): Promise<TryOk | TryErr> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${PRIMARY_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0,
          topP: 1,
          maxOutputTokens: 800,
          responseMimeType: 'application/json',
        },
      }),
    })
    const data = await res.json()
    if (!res.ok) {
      const errMsg: string = data?.error?.message || `API error ${res.status}`
      const isRateLimit = res.status === 429 || /quota|rate/i.test(errMsg)
      return { ok: false, status: res.status, error: errMsg, isRateLimit }
    }
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.[0]?.text
    if (text) return { ok: true, text }
    return { ok: false, status: 502, error: 'Empty response from Gemini', isRateLimit: false }
  } catch (e) {
    return { ok: false, status: 500, error: e instanceof Error ? e.message : String(e), isRateLimit: false }
  }
}

async function callGemini(userKey: string | undefined, prompt: string): Promise<{ text: string | null; error?: string }> {
  // Step 1: User-provided key takes priority — no rotation.
  if (userKey && userKey.trim()) {
    const r = await tryCall(userKey.trim(), prompt)
    if (r.ok) return { text: r.text }
    return { text: null, error: `[user-key] ${r.status} ${r.error}` }
  }

  const KEY_A = process.env.GEMINI_API_KEY_7 || process.env.GEMINI_API_KEY || ''
  const KEY_B = process.env.GEMINI_API_KEY_8 || process.env.GEMINI_API_KEY || ''

  if (!KEY_A && !KEY_B) return { text: null, error: 'no_key' }

  let last: TryErr = { ok: false, status: 500, error: 'Unknown error', isRateLimit: false }

  // Step 2: KEY_A (single model, no fallback model for this route)
  if (KEY_A) {
    const r = await tryCall(KEY_A, prompt)
    if (r.ok) return { text: r.text }
    last = r
  }
  // Step 3: KEY_B
  if (KEY_B && KEY_B !== KEY_A) {
    const r = await tryCall(KEY_B, prompt)
    if (r.ok) return { text: r.text }
    last = r
  }
  return { text: null, error: `[KEY_A+KEY_B failed] ${last.status} ${last.error}${last.isRateLimit ? ' (rate-limited)' : ''}` }
}

interface IncomingFact {
  kind: string
  metric: string
  valueLabel?: string
  secondaryLabel?: string
  context?: string
  fallbackHeadline: string
  fallbackEvidence: string
}

export async function POST(req: NextRequest) {
  try {
    const { facts, apiKey } = (await req.json()) as { facts: IncomingFact[]; apiKey?: string }
    if (!Array.isArray(facts) || !facts.length) {
      return NextResponse.json({ error: 'No facts provided' }, { status: 400 })
    }

    // Build the prompt
    const compactFacts = facts.map((f, i) => ({
      i,
      kind: f.kind,
      metric: f.metric,
      value: f.valueLabel ?? '',
      secondary: f.secondaryLabel ?? '',
      context: f.context ?? '',
      fallback: { headline: f.fallbackHeadline, evidence: f.fallbackEvidence },
    }))

    const prompt = `You are given ${facts.length} pre-computed data findings. Rewrite each into snappy "headline" + "evidence" strings.

FACTS:
${JSON.stringify(compactFacts, null, 2)}

Return STRICT JSON of this exact shape (an array, one object per fact, in same order, "i" preserved):
[
  { "i": 0, "headline": "string", "evidence": "string" },
  ...
]`

    const result = await callGemini(apiKey, prompt)
    if (!result.text) {
      // Either no key configured or all keys failed → log reason, then graceful UX fallback.
      if (result.error) {
        console.warn('[auto-insights] Gemini call failed, returning fallback headlines:', result.error)
      }
      return NextResponse.json({
        items: facts.map((f, i) => ({ i, headline: f.fallbackHeadline, evidence: f.fallbackEvidence })),
        humanized: false,
        ...(result.error ? { warning: result.error } : {}),
      })
    }
    const raw = result.text

    // Try to parse JSON; if it fails, fall back gracefully.
    try {
      // Strip code-fences if any model adds them despite responseMimeType.
      const cleaned = raw.trim().replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/```\s*$/, '')
      const parsed = JSON.parse(cleaned)
      if (Array.isArray(parsed)) {
        const items = facts.map((f, i) => {
          const match = parsed.find((p: { i: number }) => p?.i === i) ?? parsed[i]
          return {
            i,
            headline: (match?.headline && String(match.headline)) || f.fallbackHeadline,
            evidence: (match?.evidence && String(match.evidence)) || f.fallbackEvidence,
          }
        })
        return NextResponse.json({ items, humanized: true })
      }
    } catch { /* fall through */ }

    return NextResponse.json({
      items: facts.map((f, i) => ({ i, headline: f.fallbackHeadline, evidence: f.fallbackEvidence })),
      humanized: false,
    })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    )
  }
}
