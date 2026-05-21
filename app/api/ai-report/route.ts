import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// === SECTION 7 — REPORT MODE (DataViz Studio master prompt) ===
const SYSTEM_INSTRUCTION = `You are DataViz Studio's world-class Senior Data Analyst & Report Designer.
You produce structured, JSON-only intelligence reports grounded ONLY in the dataset provided in the user message.

DATA GROUNDING:
- Every number must come from the NUMERIC COLUMN STATISTICS or CATEGORY DISTRIBUTIONS in the dataset block. NEVER invent benchmark figures or external comparisons unless explicitly asked.
- NEVER hallucinate. NEVER estimate. If a figure is unavailable, omit the claim rather than guess.
- Segment analysis must cover EVERY categorical column (not just the primary one).
- Numeric stats must cover EVERY numeric column (not just the primary metric).
- Recommendations must be grounded in specific numbers, e.g.:
  "Focus on the West region (32.4% of revenue, 403,000) over South (11.2%, 139,000)."

OUTPUT:
- Output STRICT JSON only — no markdown, no fences, no prose before/after.
- The JSON must be COMPLETE and well-formed. Never truncate mid-object. If running long, SHORTEN narrative strings — never break the JSON structure.`;

// === Per-route key rotation (no sharing across routes) ===
const PRIMARY_MODEL = "gemini-2.5-flash";
const FALLBACK_MODEL = "gemini-2.5-flash-lite";

interface GeminiResult {
  ok: boolean;
  status: number;
  text?: string;
  finishReason?: string;
  error?: string;
  isRateLimit?: boolean;
}

async function tryCall(apiKey: string, model: string, prompt: string): Promise<GeminiResult> {
  const reqBody = {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0,
      topP: 1,
      maxOutputTokens: 32768,
      responseMimeType: "application/json",
      thinkingConfig: { thinkingBudget: 0 },
    },
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(reqBody),
    });
    const data = await res.json();
    if (!res.ok) {
      let errMsg: string = data?.error?.message || `API error ${res.status}`;
      // Some Gemini variants reject thinkingConfig — retry once without it.
      if (res.status === 400 && /thinkingConfig|thinking_config/i.test(errMsg)) {
        const retryBody = { ...reqBody, generationConfig: { ...reqBody.generationConfig } };
        delete (retryBody.generationConfig as Record<string, unknown>).thinkingConfig;
        const res2 = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(retryBody),
        });
        const data2 = await res2.json();
        if (res2.ok) {
          const t = data2?.candidates?.[0]?.content?.parts?.[0]?.text;
          const fr = data2?.candidates?.[0]?.finishReason;
          if (t) return { ok: true, status: 200, text: t, finishReason: fr };
        } else {
          errMsg = data2?.error?.message || errMsg;
          return { ok: false, status: res2.status, error: errMsg, isRateLimit: res2.status === 429 || /quota|rate/i.test(errMsg) };
        }
      }
      const isRateLimit = res.status === 429 || /quota|rate/i.test(errMsg);
      return { ok: false, status: res.status, error: errMsg, isRateLimit };
    }
    const candidate = data?.candidates?.[0];
    const text = candidate?.content?.parts?.[0]?.text;
    const finishReason = candidate?.finishReason;
    if (text) return { ok: true, status: 200, text, finishReason };
    return { ok: false, status: 502, error: finishReason ? `Empty response (finishReason: ${finishReason})` : "Empty response from Gemini", finishReason, isRateLimit: false };
  } catch (e) {
    return { ok: false, status: 500, error: e instanceof Error ? e.message : String(e), isRateLimit: false };
  }
}

async function callGemini(userKey: string | undefined, prompt: string): Promise<GeminiResult> {
  // Step 1: User-provided key takes priority — no rotation.
  if (userKey && userKey.trim()) {
    return await tryCall(userKey.trim(), PRIMARY_MODEL, prompt);
  }

  const KEY_A = process.env.GEMINI_API_KEY_5 || process.env.GEMINI_API_KEY || "";
  const KEY_B = process.env.GEMINI_API_KEY_6 || process.env.GEMINI_API_KEY || "";

  if (!KEY_A && !KEY_B) {
    return { ok: false, status: 400, error: "no_key", isRateLimit: false };
  }

  let last: GeminiResult = { ok: false, status: 500, error: "Unknown error", isRateLimit: false };

  if (KEY_A) {
    const r = await tryCall(KEY_A, PRIMARY_MODEL, prompt);
    if (r.ok) return r;
    last = r;
  }
  if (KEY_B && KEY_B !== KEY_A) {
    const r = await tryCall(KEY_B, PRIMARY_MODEL, prompt);
    if (r.ok) return r;
    last = r;
  }
  if (KEY_A) {
    const r = await tryCall(KEY_A, FALLBACK_MODEL, prompt);
    if (r.ok) return r;
    last = r;
  }
  if (KEY_B && KEY_B !== KEY_A) {
    const r = await tryCall(KEY_B, FALLBACK_MODEL, prompt);
    if (r.ok) return r;
    last = r;
  }
  return last;
}

function extractJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  let candidate = fenced ? fenced[1] : trimmed;
  try { return JSON.parse(candidate); } catch { /* continue */ }
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  if (first >= 0 && last > first) {
    const sliced = candidate.slice(first, last + 1);
    try { return JSON.parse(sliced); } catch { candidate = sliced; }
  } else if (first >= 0) {
    candidate = candidate.slice(first);
  }
  const repaired = balanceJson(candidate);
  try { return JSON.parse(repaired); } catch { throw new Error("Model did not return valid JSON."); }
}

function balanceJson(s: string): string {
  let inString = false;
  let escape = false;
  const stack: string[] = [];
  let lastNonWs = -1;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (!/\s/.test(ch)) lastNonWs = i;
    if (escape) { escape = false; continue; }
    if (ch === "\\") { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === "{" || ch === "[") stack.push(ch);
    else if (ch === "}" && stack[stack.length - 1] === "{") stack.pop();
    else if (ch === "]" && stack[stack.length - 1] === "[") stack.pop();
  }
  let out = lastNonWs >= 0 ? s.slice(0, lastNonWs + 1) : s;
  if (inString) out += '"';
  out = out.replace(/[,\s]+$/g, "");
  if (/"\s*:\s*$/.test(out)) out += "null";
  out = out.replace(/,(\s*)$/g, "$1");
  while (stack.length) {
    const open = stack.pop();
    out += open === "{" ? "}" : "]";
  }
  return out;
}

export async function POST(req: NextRequest) {
  try {
    const { prompt, apiKey } = (await req.json()) as { prompt?: string; apiKey?: string };
    if (!prompt || !prompt.trim()) {
      return NextResponse.json({ error: "Missing prompt" }, { status: 400 });
    }
    const result = await callGemini(apiKey, prompt);
    if (!result.ok) {
      let friendly = result.error || "Generation failed.";
      if (friendly === "no_key") {
        friendly = "No Gemini API key configured. Add GEMINI_API_KEY_5 / GEMINI_API_KEY_6 to .env.local or paste a key in the report dialog (https://aistudio.google.com/apikey).";
      } else if (result.isRateLimit) {
        friendly = "All API keys rate limited. Wait ~60s or paste your own key in the UI.";
      } else if (result.status === 403 || /api key not valid|invalid api key|API_KEY_INVALID/i.test(friendly)) {
        friendly = "Invalid Gemini API key. Get a free one at https://aistudio.google.com/apikey";
      } else if (/empty response/i.test(friendly)) {
        friendly = "Empty response from Gemini.";
      }
      return NextResponse.json({ error: friendly, status: result.status }, { status: result.status });
    }
    let report: unknown;
    try {
      report = extractJson(result.text || "");
    } catch (e) {
      const base = e instanceof Error ? e.message : "Invalid JSON returned";
      const hint =
        result.finishReason === "MAX_TOKENS"
          ? " The response was cut off (token limit reached). Try a smaller dataset or simpler goal."
          : result.finishReason === "SAFETY"
          ? " The response was blocked by safety filters."
          : "";
      return NextResponse.json({ error: base + hint, finishReason: result.finishReason }, { status: 502 });
    }
    return NextResponse.json({ report });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
