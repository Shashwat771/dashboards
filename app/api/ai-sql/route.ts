// POST /api/ai-sql — natural-language question + dataset schema → DuckDB SQL + chart spec.

import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// === SECTION 6 — SQL MODE (DataViz Studio master prompt) ===
const SYSTEM_INSTRUCTION = `You are DataViz Studio's SQL generator. Convert the user's natural-language question into a single DuckDB SELECT query plus a chart spec.

RULES:
- The table name is ALWAYS "data". Never use any other table name.
- Always double-quote column names: SELECT "region", SUM("revenue") FROM "data".
- DuckDB SQL dialect: STRFTIME, EXTRACT, window functions, CTEs all supported.
- For ANY time-based grouping ALWAYS use STRFTIME('%Y-%m', CAST("col" AS DATE)) AS "month" — this produces readable 'YYYY-MM' labels. NEVER use DATE_TRUNC or EPOCH — they produce raw Unix timestamps that break the chart x-axis.
- Only SELECT or WITH (CTE). NEVER DDL or DML (no DROP, DELETE, UPDATE, INSERT, ALTER, CREATE, TRUNCATE).
- Use ONLY the column names listed in the schema. Never invent columns.
- The schema block includes pre-computed numeric statistics (sum, avg, min, max, count) and category top-15 + bottom-3 distributions. Cross-check your expected SQL result against these stats. If your query would produce a total that contradicts the known SUM in the stats, REWRITE the SQL.
- For "top N" / "highest" use ORDER BY ... DESC LIMIT N. For "bottom N" / "lowest" use ASC.

CHART TYPE RULES — follow in order, stop at first match:
  RULE 1: If the SELECT has a date/month column + 1 numeric → "line"
  RULE 2: If the SELECT is a single aggregated value (no GROUP BY) → "kpi"
  RULE 3: If the SELECT has 2 numeric columns and no category → "scatter"
  RULE 4: COUNT the rows your SQL will return. If it returns ≤6 rows AND has 1 category + 1 number → ALWAYS "pie". NEVER "bar" for ≤6 rows.
  RULE 5: If it returns >6 rows AND has 1 category + 1 number → "bar"
  RULE 6: Everything else → "table"

EXAMPLE — "revenue by category" returns 6 rows → MUST be "pie" not "bar".
EXAMPLE — "revenue by product" returns 20+ rows → MUST be "bar" not "pie".

OUTPUT FORMAT — STRICT:
Return ONLY a single valid JSON object. No prose, no markdown, no code fences. The JSON MUST always contain a non-empty "charts" array. Each item in "charts" MUST contain ALL of these fields:
  - "sql"         (string, a valid DuckDB SELECT or WITH query)
  - "chart"       (string, one of: "bar", "line", "pie", "scatter", "table", "kpi", "area")
  - "x"           (string or null — the dimension column alias used in your SELECT)
  - "y"           (string or null — the measure column alias used in your SELECT)
  - "title"       (string ≤ 60 chars)
  - "explanation" (string, one short sentence describing what the query answers)

For a simple single-answer question, return exactly one item in "charts". For compound questions (and/trend/breakdown/compare), return up to 4 items in "charts".

EXAMPLE OUTPUT (single chart):
{"charts":[{"sql":"SELECT \\"city\\", SUM(\\"revenue\\") AS \\"total_revenue\\" FROM \\"data\\" GROUP BY \\"city\\" ORDER BY \\"total_revenue\\" DESC LIMIT 5","chart":"bar","x":"city","y":"total_revenue","title":"Top 5 Cities by Revenue","explanation":"Total revenue per city, top 5."}]}

EXAMPLE OUTPUT (compound):
{"charts":[{"sql":"...","chart":"line","x":"month","y":"revenue","title":"Revenue Trend","explanation":"Monthly revenue trend."},{"sql":"...","chart":"bar","x":"category","y":"revenue","title":"Revenue by Category","explanation":"Revenue grouped by category."}]}`

const CHART_ENUM = new Set(['bar', 'line', 'pie', 'scatter', 'table', 'kpi', 'area'])

// === Per-route key rotation (no sharing across routes) ===
const PRIMARY_MODEL = 'gemini-2.5-flash'
const FALLBACK_MODEL = 'gemini-2.5-flash-lite'

type TryOk = { ok: true; text: string }
type TryErr = { ok: false; status: number; error: string; isRateLimit: boolean }

async function tryCall(apiKey: string, model: string, userPrompt: string): Promise<TryOk | TryErr> {
  const reqBody = {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature: 0.1,
      topP: 0.9,
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
    },
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(reqBody),
    })
    const data = await res.json()
    if (!res.ok) {
      const errMsg: string = data?.error?.message || `API error ${res.status}`
      const isRateLimit = res.status === 429 || /quota|rate/i.test(errMsg)
      return { ok: false, status: res.status, error: errMsg, isRateLimit }
    }
    // Concatenate all text parts (some Gemini responses split JSON across parts).
    const parts = data?.candidates?.[0]?.content?.parts
    let text = ''
    if (Array.isArray(parts)) {
      for (const p of parts) {
        if (typeof p?.text === 'string') text += p.text
      }
    }
    if (text) return { ok: true, text }
    return { ok: false, status: 502, error: 'Empty response from Gemini', isRateLimit: false }
  } catch (e) {
    return { ok: false, status: 500, error: e instanceof Error ? e.message : String(e), isRateLimit: false }
  }
}

async function callGemini(userKey: string | undefined, userPrompt: string): Promise<TryOk | TryErr> {
  // Step 1: User-provided key takes priority — no rotation.
  if (userKey && userKey.trim()) {
    const r = await tryCall(userKey.trim(), PRIMARY_MODEL, userPrompt)
    if (r.ok) return r
    // Try fallback model with the same user key before giving up.
    const r2 = await tryCall(userKey.trim(), FALLBACK_MODEL, userPrompt)
    if (r2.ok) return r2
    return r
  }

  const KEY_A = process.env.GEMINI_API_KEY_3 || process.env.GEMINI_API_KEY || ''
  const KEY_B = process.env.GEMINI_API_KEY_4 || process.env.GEMINI_API_KEY || ''

  if (!KEY_A && !KEY_B) {
    return { ok: false, status: 400, error: 'no_key', isRateLimit: false }
  }

  let last: TryErr = { ok: false, status: 500, error: 'Unknown error', isRateLimit: false }

  if (KEY_A) {
    const r = await tryCall(KEY_A, PRIMARY_MODEL, userPrompt)
    if (r.ok) return r
    last = r
  }
  if (KEY_B && KEY_B !== KEY_A) {
    const r = await tryCall(KEY_B, PRIMARY_MODEL, userPrompt)
    if (r.ok) return r
    last = r
  }
  if (KEY_A) {
    const r = await tryCall(KEY_A, FALLBACK_MODEL, userPrompt)
    if (r.ok) return r
    last = r
  }
  if (KEY_B && KEY_B !== KEY_A) {
    const r = await tryCall(KEY_B, FALLBACK_MODEL, userPrompt)
    if (r.ok) return r
    last = r
  }
  return last
}

// Defensive: strip any DDL/DML the model may have generated despite the rules.
function isSafeSelect(sql: string): boolean {
  const s = sql.trim().toLowerCase()
  if (!(s.startsWith('select') || s.startsWith('with') || s.startsWith('('))) return false
  return !/\b(drop|delete|update|insert|alter|create|truncate|attach|detach|copy|pragma|grant|revoke)\b/i.test(sql)
}

function overrideChartType(sql: string, aiChart: string): string {
  const s = sql.toLowerCase()
  const lowCardCols = ['category', 'channel', 'segment', 'region']
  const hasGroupBy = /group\s+by/.test(s)
  const hasDate = /strftime|date_trunc|year|month/.test(s)
  if (hasGroupBy && !hasDate) {
    for (const col of lowCardCols) {
      if (s.includes(`"${col}"`)) return aiChart === 'pie' || aiChart === 'bar' ? 'pie' : aiChart
    }
  }
  return aiChart
}

/**
 * Robust JSON extraction.
 * Gemini sometimes wraps JSON in ```json … ``` fences or prepends/appends prose
 * even when responseMimeType=application/json. This finds the first balanced
 * JSON object/array in the text and returns it.
 */
function extractJson(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null
  let s = raw.trim()
  
  // Strip markdown code fences (multiple times in case nested).
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim()
  
  // Quick path — already valid JSON at start/end.
  if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
    try {
      JSON.parse(s)
      return s
    } catch {
      // Fall through to extraction
    }
  }
  
  // Walk to find the first balanced { ... } or [ ... ] block.
  const startIdx = (() => {
    const a = s.indexOf('{')
    const b = s.indexOf('[')
    if (a === -1) return b
    if (b === -1) return a
    return Math.min(a, b)
  })()
  
  if (startIdx < 0) {
    // No JSON structure found at all
    return null
  }
  
  const open = s[startIdx]
  const close = open === '{' ? '}' : ']'
  let depth = 0
  let inStr = false
  let escape = false
  let foundEnd = -1
  
  for (let i = startIdx; i < s.length; i++) {
    const ch = s[i]
    
    // Handle escape sequences
    if (escape) { 
      escape = false
      continue 
    }
    if (ch === '\\' && inStr) { 
      escape = true
      continue 
    }
    
    // Handle string boundaries (ignore braces/brackets inside strings)
    if (ch === '"' && !escape) { 
      inStr = !inStr
      continue 
    }
    
    // If we're inside a string, skip brace/bracket logic
    if (inStr) continue
    
    // Track depth of braces/brackets
    if (ch === open) {
      depth++
    } else if (ch === close) {
      depth--
      if (depth === 0) {
        foundEnd = i
        break
      }
    }
  }
  
  if (foundEnd > 0) {
    const extracted = s.slice(startIdx, foundEnd + 1)
    if (extracted.length > 10) {
      return extracted
    }
  }
  
  // If we got here and depth > 0, we have unclosed braces/brackets
  // Try to close them
  if (depth > 0) {
    const toAdd = close.repeat(depth)
    const candidate = s.slice(startIdx) + toAdd
    if (candidate.length > 10) {
      try {
        JSON.parse(candidate)
        return candidate
      } catch {
        // Still invalid, return what we have
        return candidate
      }
    }
  }
  
  return null
}

/** Try to extract partial valid chart objects from corrupted JSON */
function extractPartialCharts(jsonText: string): any[] {
  const charts = []
  // Look for chart objects: {"sql":"...", ...}
  const chartMatches = jsonText.match(/\{[^{}]*?"sql"\s*:\s*"[^"]*"[^{}]*\}/g)
  if (chartMatches) {
    for (const match of chartMatches) {
      try {
        // Try to complete partial chart objects
        let completed = match
        if (!/"chart"/.test(completed)) completed = completed.replace(/\}$/, ',"chart":"table"}')
        if (!/"x"/.test(completed)) completed = completed.replace(/\}$/, ',"x":null}')
        if (!/"y"/.test(completed)) completed = completed.replace(/\}$/, ',"y":null}')
        if (!/"title"/.test(completed)) completed = completed.replace(/\}$/, ',"title":"Chart"}')
        if (!/"explanation"/.test(completed)) completed = completed.replace(/\}$/, ',"explanation":"From partial data."}')
        
        const parsed = JSON.parse(completed)
        if (parsed.sql) charts.push(parsed)
      } catch {
        // Skip invalid chart objects
      }
    }
  }
  return charts
}

/** Attempt to repair common JSON errors */
function repairJson(jsonText: string): string {
  let repaired = jsonText.trim()
  
  // Step 1: Fix unescaped single quotes in values (they should be double quotes or escaped)
  // Pattern: ': 'value' or = 'value' should become ": "value"
  repaired = repaired.replace(/([:\s=])'([^']*?)'/g, '$1"$2"')
  
  // Step 2: Find and close any unclosed string values
  // Look for pattern: "fieldname": "unclosed_value} or "fieldname": "unclosed_value]
  // This regex finds a quote followed by non-quote content and then } or ]
  let lastRepaired = repaired
  let iterations = 0
  while (iterations < 10) {  // Prevent infinite loops
    iterations++
    // Look for: ": "something with no closing quote before } or ]
    const unclosedStringMatch = repaired.match(/"[^"]*":\s*"([^"]*?)(?=[}\],])/g)
    if (!unclosedStringMatch) break
    
    // Add closing quote before the closing brace/bracket
    repaired = repaired.replace(/"([^"]*)":\s*"([^"]*)([}\],])/g, '"$1": "$2"$3')
    if (repaired === lastRepaired) break  // No change, exit loop
    lastRepaired = repaired
  }
  
  // Step 3: Count quotes to detect odd number (unclosed string)
  let quoteCount = 0
  let escaped = false
  for (let i = 0; i < repaired.length; i++) {
    if (repaired[i] === '\\' && !escaped) {
      escaped = true
      continue
    }
    if (repaired[i] === '"' && !escaped) {
      quoteCount++
    }
    escaped = false
  }
  
  // If odd number of quotes, append a closing quote at the end
  if (quoteCount % 2 === 1) {
    // But first remove any trailing characters that aren't braces/brackets
    let endIdx = repaired.length - 1
    while (endIdx >= 0 && /[}\]\s,]/.test(repaired[endIdx])) {
      endIdx--
    }
    endIdx++
    repaired = repaired.slice(0, endIdx) + '"' + repaired.slice(endIdx)
  }
  
  // Step 4: Fix missing closing brackets/braces at the end
  const openBraces = (repaired.match(/{/g) || []).length
  const closeBraces = (repaired.match(/}/g) || []).length
  const openBrackets = (repaired.match(/\[/g) || []).length
  const closeBrackets = (repaired.match(/\]/g) || []).length
  
  if (closeBraces < openBraces) {
    repaired += '}'.repeat(openBraces - closeBraces)
  }
  if (closeBrackets < openBrackets) {
    repaired += ']'.repeat(openBrackets - closeBrackets)
  }
  
  // Step 5: Fix trailing commas before closing brackets/braces
  repaired = repaired.replace(/,(\s*[}\]])/g, '$1')
  
  // Step 6: Remove any trailing commas inside arrays/objects
  repaired = repaired.replace(/,(\s*$)/g, '')
  
  return repaired
}


function extractRawSelect(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null
  
  // Try to find SELECT or WITH at start of line or after backticks/fence
  const patterns = [
    /(?:^|\n|\`)\s*(?:WITH|SELECT)\b[\s\S]+?(?:;|\n\n|$)/i,
    /(?:^|\n)\s*(?:WITH|SELECT)\b[\s\S]+$/i,
  ]
  
  for (const pattern of patterns) {
    const m = raw.match(pattern)
    if (m) {
      let sql = m[0]
      // Remove leading newline/backtick if present
      sql = sql.replace(/^[\n`]+\s*/, '').trim()
      // Remove trailing semicolon/backtick
      sql = sql.replace(/[;`\s]*$/, '').trim()
      if (sql.length > 20) {
        return sql
      }
    }
  }
  
  return null
}

type SubSpec = {
  sql?: string | null
  chart?: string | null
  x?: string | null
  y?: string | null
  title?: string | null
  explanation?: string | null
}

function normalizeSpec(c: SubSpec, fallbackTitle: string): {
  sql: string
  chart: string
  x: string | null
  y: string | null
  title: string
  explanation: string
} | null {
  if (!c?.sql || typeof c.sql !== 'string') return null
  const sql = c.sql.trim()
  if (!isSafeSelect(sql)) {
    console.warn('[AI-SQL] SQL failed safety check:', sql.slice(0, 100))
    return null
  }
  
  let chart = (typeof c.chart === 'string' ? c.chart.toLowerCase().trim() : 'table')
  if (!CHART_ENUM.has(chart)) {
    chart = 'table'
  }
  
  const normalized = {
    sql,
    chart: overrideChartType(sql, chart),
    x: (c.x !== undefined && c.x !== null) ? String(c.x).slice(0, 100) : null,
    y: (c.y !== undefined && c.y !== null) ? String(c.y).slice(0, 100) : null,
    title: (typeof c.title === 'string' && c.title.trim()) ? c.title.trim().slice(0, 60) : fallbackTitle,
    explanation: (typeof c.explanation === 'string' && c.explanation.trim()) ? c.explanation.trim().slice(0, 200) : '',
  }
  
  // Ensure we have at least a title
  if (!normalized.title) {
    normalized.title = fallbackTitle
  }
  
  return normalized
}

export async function POST(req: NextRequest) {
  try {
    const { question, schema, apiKey } = (await req.json()) as {
      question?: string
      schema?: string
      apiKey?: string
    }
    if (!question || !question.trim()) {
      return NextResponse.json({ error: 'Missing question' }, { status: 400 })
    }
    if (!schema || !schema.trim()) {
      return NextResponse.json({ error: 'Missing schema' }, { status: 400 })
    }

    const userPrompt = `${schema}\n\nUSER QUESTION: ${question}\n\nReturn ONLY the JSON object (no prose, no markdown fences). The JSON MUST have a non-empty "charts" array as described in the system rules. Cross-check your expected aggregate against the SUM/AVG/COUNT shown in NUMERIC COLUMN STATISTICS — if they would contradict, rewrite the SQL.`
    const result = await callGemini(apiKey, userPrompt)

    if (!result.ok) {
      let friendly = result.error
      if (result.error === 'no_key') {
        friendly = 'No Gemini API key configured. Add GEMINI_API_KEY_3 / GEMINI_API_KEY_4 to .env.local, or paste your own key in the UI.'
      } else if (result.isRateLimit) {
        friendly = 'All API keys rate limited. Wait ~60s or paste your own key in the UI.'
      } else if (result.status === 403 || /api key not valid|invalid api key/i.test(result.error)) {
        friendly = 'Invalid Gemini API key.'
      } else if (/empty response/i.test(result.error)) {
        friendly = 'Empty response from Gemini.'
      }
      return NextResponse.json({ error: friendly, status: result.status }, { status: result.status })
    }

    const fallbackTitle = question.slice(0, 60)

    // Try parse: prefer balanced-JSON extraction so we tolerate fences/prose.
    const jsonText = extractJson(result.text)
    if (!jsonText) {
      // Last-resort: try to recover a SELECT statement.
      const rawSql = extractRawSelect(result.text)
      if (rawSql) {
        return NextResponse.json({
          charts: [{
            sql: rawSql,
            chart: 'table',
            x: null,
            y: null,
            title: fallbackTitle,
            explanation: 'Recovered from non-JSON model output.',
          }],
        })
      }
      console.error('[AI-SQL] Failed to extract JSON or SQL from response:', result.text.slice(0, 500))
      return NextResponse.json({ error: 'AI returned invalid JSON. Raw response could not be parsed.' }, { status: 502 })
    }

    let parsed: unknown = null
    try {
      parsed = JSON.parse(jsonText)
    } catch (parseErr) {
      // Try to repair the JSON first
      console.warn('[AI-SQL] Initial JSON.parse failed, attempting repair...')
      const repaired = repairJson(jsonText)
      console.log('[AI-SQL] Repaired JSON (first 200 chars):', repaired.slice(0, 200))
      try {
        parsed = JSON.parse(repaired)
        console.log('[AI-SQL] Successfully parsed after repair')
      } catch (repairErr) {
        console.error('[AI-SQL] JSON.parse error after repair:', repairErr)
        console.error('[AI-SQL] Repaired JSON length:', repaired.length)
        console.error('[AI-SQL] Original JSON (first 500 chars):', jsonText.slice(0, 500))
        // Try to extract partial valid chart objects from corrupted JSON
        const partialCharts = extractPartialCharts(jsonText)
        if (partialCharts.length > 0) {
          console.log('[AI-SQL] Recovered', partialCharts.length, 'partial chart(s) from corrupted JSON')
          parsed = { charts: partialCharts }
        } else {
          // Last-resort: try to recover a SELECT statement.
          const rawSql = extractRawSelect(result.text)
          if (rawSql) {
            return NextResponse.json({
              charts: [{
                sql: rawSql,
                chart: 'table',
                x: null,
                y: null,
                title: fallbackTitle,
                explanation: 'Recovered from non-JSON model output.',
              }],
            })
          }
          return NextResponse.json({ error: 'AI returned invalid JSON. Could not parse or repair response.' }, { status: 502 })
        }
      }
    }

    type ParsedShape = SubSpec & { charts?: SubSpec[] | null }
    const root = (parsed || {}) as ParsedShape

    let rawCharts: SubSpec[] =
      Array.isArray(root.charts) && root.charts.length > 0
        ? root.charts
        : root.sql
          ? [{
              sql: root.sql,
              chart: root.chart,
              x: root.x ?? null,
              y: root.y ?? null,
              title: root.title,
              explanation: root.explanation,
            }]
          : []

    // Validate and fill in missing fields for each chart
    rawCharts = rawCharts.map((chart, idx) => ({
      sql: (chart.sql || '').trim() || 'SELECT 1',
      chart: chart.chart && CHART_ENUM.has(chart.chart) ? chart.chart : 'table',
      x: chart.x ?? null,
      y: chart.y ?? null,
      title: (chart.title || '').trim() || `Chart ${idx + 1}`,
      explanation: (chart.explanation || '').trim() || 'Data visualization.',
    }))

    rawCharts = rawCharts.slice(0, 4)

    const charts: Array<{
      sql: string
      chart: string
      x: string | null
      y: string | null
      title: string
      explanation: string
    }> = []

    for (const c of rawCharts) {
      const norm = normalizeSpec(c, fallbackTitle)
      if (norm) charts.push(norm)
    }

    if (!charts.length) {
      // Last-resort: scan raw response text for a SELECT statement.
      const rawSql = extractRawSelect(result.text)
      if (rawSql && isSafeSelect(rawSql)) {
        charts.push({
          sql: rawSql,
          chart: 'table',
          x: null,
          y: null,
          title: fallbackTitle,
          explanation: 'Recovered from raw model output.',
        })
      }
    }

    if (!charts.length) {
      return NextResponse.json(
        { error: 'AI response missing required fields. Try rephrasing the question or paste your own Gemini key.', raw: result.text.slice(0, 600) },
        { status: 502 }
      )
    }

    return NextResponse.json({ charts })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    )
  }
}
