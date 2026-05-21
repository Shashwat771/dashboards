// Builds schema + statistics prompts for /api/ai-sql.

import type { DataRow, ColumnInfo } from './dataviz-types'

export type ChartKind = 'bar' | 'line' | 'area' | 'pie' | 'scatter' | 'table' | 'kpi'

export interface AiSqlSpec {
  sql: string
  chart: ChartKind
  x: string | null
  y: string | null
  title: string
  explanation: string
}

function sample<T>(arr: T[], n: number): T[] {
  if (arr.length <= n) return arr
  const step = Math.max(1, Math.floor(arr.length / n))
  const out: T[] = []
  for (let i = 0; i < arr.length && out.length < n; i += step) out.push(arr[i])
  return out
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return String(n)
  if (Math.abs(n) >= 1000) return n.toLocaleString(undefined, { maximumFractionDigits: 2 })
  if (Number.isInteger(n)) return n.toString()
  return n.toFixed(2)
}

function numericStats(rows: DataRow[], col: string): string {
  const nums = rows.map((r) => Number(r[col])).filter((n) => Number.isFinite(n))
  if (!nums.length) return 'no numeric values'
  const n = nums.length
  const sum = nums.reduce((a, b) => a + b, 0)
  const avg = sum / n
  const min = Math.min(...nums)
  const max = Math.max(...nums)
  return `sum=${fmt(sum)}, avg=${fmt(avg)}, min=${fmt(min)}, max=${fmt(max)}, count=${n}`
}

function categoricalStats(rows: DataRow[], col: string, rankByCol: string | null): string {
  const numCols = rows.length
    ? Object.keys(rows[0]).filter(k => k !== col && Number.isFinite(Number(rows[0][k])))
    : []
  const groups: Record<string, { count: number; sums: Record<string, number> }> = {}
  for (const r of rows) {
    const k = String(r[col] ?? '')
    if (!k) continue
    if (!groups[k]) groups[k] = { count: 0, sums: {} }
    groups[k].count += 1
    for (const n of numCols) {
      const v = Number(r[n])
      if (Number.isFinite(v)) groups[k].sums[n] = (groups[k].sums[n] || 0) + v
    }
  }
  const entries = Object.entries(groups)
  if (!entries.length) return 'no values'
  const sorted = entries.sort((a, b) =>
    ((b[1].sums[rankByCol ?? ''] || b[1].count) - (a[1].sums[rankByCol ?? ''] || a[1].count))
  )
  const total = sorted.length
  const fmtRow = ([k, v]: [string, { count: number; sums: Record<string, number> }]) => {
    const parts = numCols.map(n => `${n}=${fmt(v.sums[n] || 0)}`).join(', ')
    return `${k}: ${parts}, n=${v.count}`
  }
  const top = sorted.slice(0, 15).map(fmtRow).join(' | ')
  return `distinct=${total}, ranked by SUM(${rankByCol}): ${top}`
}

export function buildSchemaPrompt(
  rows: DataRow[],
  columns: ColumnInfo,
  fileName: string
): string {
  const lines: string[] = []
  lines.push(`TABLE: data (${rows.length} rows, fully loaded — no sampling)`)
  lines.push(`FILE: ${fileName || 'dataset'}`)
  lines.push('')
  lines.push('COLUMNS (name :: type :: stats — pre-computed from ALL rows):')

 const preferredMetrics = ['revenue', 'Revenue', 'sales', 'Sales', 'amount', 'Amount']
const metric = preferredMetrics.find(m => columns.num.includes(m)) ?? columns.num[0]
  for (const c of columns.all) {
    const isNum = columns.num.includes(c)
    const isDate = columns.dt.includes(c)
    const kind = isNum ? 'NUMERIC' : isDate ? 'DATE' : 'TEXT'
    const stats = isNum
      ? numericStats(rows, c)
      : isDate
      ? `count=${rows.filter((r) => r[c] != null && r[c] !== '').length}`
      : categoricalStats(rows, c, metric)
    lines.push(`  "${c}" :: ${kind} :: ${stats}`)
  }

  lines.push('')
  lines.push('SAMPLE ROWS (first 20 — examples only, never aggregate from these):')
  for (const r of sample(rows, 20)) {
    const compact: Record<string, unknown> = {}
    for (const c of columns.all) compact[c] = r[c]
    lines.push('  ' + JSON.stringify(compact))
  }

  lines.push('')
  lines.push('SQL DIALECT: DuckDB. Use double-quotes for column names.')
  lines.push('Table name is always "data". Never reference any other table.')
  lines.push('For ANY time-based grouping ALWAYS use STRFTIME(\'%Y-%m\', CAST("col" AS DATE)) AS "month" — NEVER DATE_TRUNC or EPOCH (they produce raw timestamps).')
  lines.push('Only SELECT / WITH allowed. No DDL, no DML.')
  return lines.join('\n')
}

export async function generateSqlSpec(
  question: string,
  rows: DataRow[],
  columns: ColumnInfo,
  fileName: string,
  apiKey?: string
): Promise<{ charts: AiSqlSpec[] }> {
  const schema = buildSchemaPrompt(rows, columns, fileName)
  const res = await fetch('/api/ai-sql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, schema, apiKey }),
  })
  const data = (await res.json()) as { charts?: AiSqlSpec[]; error?: string } & AiSqlSpec
  if (!res.ok) throw new Error(data?.error || `API error ${res.status}`)
  if (Array.isArray(data?.charts) && data.charts.length > 0) {
    return { charts: data.charts }
  }
  // Backwards-compat: legacy single-spec response
  return { charts: [data as AiSqlSpec] }
}

export function suggestQuestions(columns: ColumnInfo): string[] {
  const out: string[] = []
  const n = columns.num[0]
  const c = columns.cat[0]
  const d = columns.dt[0]
  if (n && c) out.push(`top 5 ${c} by ${n}`)
  if (n && d) out.push(`${n} trend by month`)
  if (n && columns.cat[1]) out.push(`average ${n} by ${columns.cat[1]}`)
  if (!out.length && n) out.push(`distribution of ${n}`)
  if (!out.length && c) out.push(`count of rows by ${c}`)
  return out.slice(0, 3)
}
