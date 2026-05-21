'use client'

import { useState, useMemo } from 'react'
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
  ScatterChart, Scatter, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, Legend, LabelList,
} from 'recharts'
import type { SqlResult } from '@/lib/duckdb-client'
import type { AiSqlSpec, ChartKind } from '@/lib/ai-sql-generator'
import { pickChart } from '@/lib/ai-chart-picker'
import { pinView } from '@/lib/pinned-views'
import { CHART_COLORS } from '@/lib/dataviz-types'
import { useDataViz } from '@/lib/dataviz-store'
import { ChartTypeSwitcher, type ChartType } from './ChartTypeSwitcher'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/ui/popover'

interface AiSqlResultProps {
  specs: AiSqlSpec[]
  results: SqlResult[]
  question: string
  onEditSql?: (sql: string) => void
  onDeleteChart?: (idx: number) => void
}

// ---------- helpers ----------
function toNumber(v: unknown): number {
  if (typeof v === 'number') return v
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

function smartFormat(n: number, colName?: string): string {
  if (!Number.isFinite(n)) return '—'
  const name = (colName || '').toLowerCase()
  const isPct =
    /%/.test(colName || '') ||
    /\b(pct|percent|rate|ratio|share|cv|coeff|coefficient_of_variation)\b/.test(name) ||
    /_pct$|_percent$|_rate$/.test(name)
  const isCur =
    /\b(price|revenue|cost|sales|profit|amount|usd|spend|gmv|aov|arpu|earnings|income|expense)\b/.test(name) ||
    /^\$/.test(colName || '')
  const abs = Math.abs(n)

  if (isPct) {
    const v = abs <= 1 ? n * 100 : n
    return v.toFixed(1) + '%'
  }
  const compact = (val: number) => {
    const a = Math.abs(val)
    if (a >= 1e9) return (val / 1e9).toFixed(2) + 'B'
    if (a >= 1e6) return (val / 1e6).toFixed(2) + 'M'
    if (a >= 1e3) return (val / 1e3).toFixed(1) + 'K'
    if (a < 1 && a > 0) return val.toFixed(3)
    return Math.round(val).toLocaleString()
  }
  if (isCur) return '$' + compact(n)
  return compact(n)
}

function prettyLabel(s?: string): string {
  if (!s) return ''
  if (/^[A-Z%0-9_]+$/.test(s) && s.length <= 6) return s
  return s
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatNumber(n: number): string {
  return smartFormat(n)
}

function topNWithOther<T extends Record<string, unknown>>(
  data: T[],
  xKey: string,
  yKey: string,
  n = 10,
): T[] {
  if (data.length <= n) return data
  const sorted = [...data].sort((a, b) => toNumber(b[yKey]) - toNumber(a[yKey]))
  const head = sorted.slice(0, n)
  const tail = sorted.slice(n)
  const otherTotal = tail.reduce((s, r) => s + toNumber(r[yKey]), 0)
  if (otherTotal === 0) return head
  const other = { [xKey]: 'Other', [yKey]: otherTotal, __isOther: true } as unknown as T
  return [...head, other]
}

// ---------- export helpers (inline) ----------
function toCSV(cols: string[], rows: Record<string, unknown>[]): string {
  const esc = (v: unknown): string => {
    if (v === null || v === undefined) return ''
    const s = typeof v === 'string' ? v : String(v)
    // Escape quotes and wrap in quotes if contains special chars
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"'
    return s
  }
  const header = cols.map(esc).join(',')
  const body = rows.map(r => cols.map(c => esc(r[c])).join(',')).join('\r\n')
  return header + '\r\n' + body
}

function download(name: string, content: string, type: string): void {
  try {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.style.display = 'none'
    
    // Append to body, click, and remove
    document.body.appendChild(link)
    link.click()
    
    // Clean up
    setTimeout(() => {
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }, 100)
  } catch (err) {
    console.error('Export failed:', err)
    // Fallback: try to open in new window
    try {
      const dataUrl = 'data:' + type + ';charset=utf-8,' + encodeURIComponent(content)
      window.open(dataUrl, '_blank')
    } catch {
      alert('Export failed. Please try again or use copy to clipboard instead.')
    }
  }
}

function slug(t: string): string {
  const base = (t || 'chart')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return `${base || 'chart'}-${Date.now()}`
}

// ---------- valid switch helper ----------
function isValidSwitch(kind: ChartType, result: SqlResult): boolean {
  if (kind === 'table') return true
  const numCols = result.columns.filter(c =>
    result.rows.some(r => Number.isFinite(Number(r[c])))
  )
  if (kind === 'line' || kind === 'area') {
    return result.columns.length >= 2
  }
  if (kind === 'pie') {
    if (!result.columns.length) return false
    const xCol = result.columns[0]
    const distinct = new Set(result.rows.map(r => String(r[xCol] ?? '')))
    return distinct.size <= 8
  }
  if (kind === 'scatter') {
    return numCols.length >= 2
  }
  return true // bar
}

// ---------- tooltip ----------
const BrutalistTooltip = ({
  active, payload, label, yKey,
}: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color?: string; payload?: Record<string, unknown> }>
  label?: string | number
  yKey?: string
}) => {
  if (!active || !payload || !payload.length) return null
  const labelStr = label !== undefined && label !== '' ? String(label) : ''
  return (
    <div
      className="bg-[var(--surface)] border-2 border-[var(--foreground)] px-3 py-2 font-mono text-[11px] min-w-[140px]"
      style={{ boxShadow: '3px 3px 0 0 var(--foreground)' }}
    >
      {labelStr && (
        <div className="font-display font-extrabold text-[12px] text-[var(--foreground)] mb-1.5 max-w-[240px] truncate">
          {prettyLabel(labelStr)}
        </div>
      )}
      {payload.map((p, i) => {
        const seriesName = p.name || yKey || ''
        const niceName = prettyLabel(seriesName)
        const showName = niceName.toLowerCase() !== prettyLabel(labelStr).toLowerCase()
        return (
          <div key={i} className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 inline-block border border-[var(--foreground)] flex-shrink-0"
              style={{ background: p.color || CHART_COLORS[0] }}
            />
            {showName && (
              <span className="text-[var(--foreground-muted)] truncate">{niceName}</span>
            )}
            <span className={`${showName ? 'ml-auto' : ''} font-bold text-[var(--foreground)]`}>
              {smartFormat(toNumber(p.value), seriesName)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ---------- chart renderer ----------
function renderChart(
  kind: ChartKind | ChartType,
  x: string | null,
  y: string | null,
  result: SqlResult,
  onDrill?: (col: string, val: string) => void,
) {
  const { rows } = result
  if (!rows.length) {
    return (
      <div className="text-[var(--foreground-dim)] font-mono text-[11px] py-6 text-center">
        No rows returned.
      </div>
    )
  }

  if (kind === 'kpi') {
    const col = y || result.columns[0]
    const val = toNumber(rows[0][col])
    return (
      <div data-testid="ai-sql-kpi" className="py-6 text-center">
        <div className="font-display text-[42px] font-black text-[var(--c1)] leading-none">
          {smartFormat(val, col)}
        </div>
        <div className="font-mono text-[10px] text-[var(--foreground-dim)] mt-2 uppercase tracking-widest">
          {col}
        </div>
      </div>
    )
  }

  if (kind === 'table' || !x || !y) {
    return (
      <div data-testid="ai-sql-table" className="overflow-auto max-h-[280px] border border-[var(--border)] rounded-[var(--radius)]">
        <table className="w-full text-[11px] font-mono">
          <thead className="bg-[var(--surface-2)] sticky top-0">
            <tr>
              {result.columns.map((c) => (
                <th key={c} className="px-2 py-1.5 text-left text-[var(--foreground-dim)] font-bold border-b border-[var(--border)]">{prettyLabel(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 100).map((r, i) => (
              <tr key={i} className="odd:bg-[var(--background-3)]">
                {result.columns.map((c) => (
                  <td key={c} className="px-2 py-1 text-[var(--foreground-muted)] border-b border-[var(--border)]">
                    {r[c] === null || r[c] === undefined
                      ? '—'
                      : typeof r[c] === 'number'
                        ? smartFormat(r[c] as number, c)
                        : String(r[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length > 100 && (
          <div className="font-mono text-[10px] text-[var(--foreground-dim)] px-2 py-1">
            + {rows.length - 100} more rows
          </div>
        )}
      </div>
    )
  }

  const numericData = rows.map((r) => ({ ...r, [y]: toNumber(r[y]) }))

  if (kind === 'pie') {
    const pieData = topNWithOther(numericData, x, y, 7)
    const total = pieData.reduce((s, r) => s + toNumber((r as Record<string, unknown>)[y]), 0)
    return (
      <ResponsiveContainer width="100%" height={200}>
        <PieChart>
          <Pie
            data={pieData} dataKey={y} nameKey={x} cx="50%" cy="50%"
            innerRadius={55} outerRadius={90} paddingAngle={1}
            stroke="var(--surface)" strokeWidth={2}
            isAnimationActive animationDuration={500}
            onClick={(d: unknown) => {
              const entry = d as Record<string, unknown>
              const label = entry?.[x]
              if (onDrill && label !== undefined && label !== 'Other') onDrill(x, String(label))
            }}
            label={(entry: Record<string, unknown>) => {
              const v = toNumber(entry[y])
              const pct = total > 0 ? (v / total) * 100 : 0
              return pct >= 5 ? `${pct.toFixed(0)}%` : ''
            }}
            labelLine={false}
          >
            {pieData.map((_, i) => (
              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} style={{ cursor: onDrill ? 'pointer' : 'default' }} />
            ))}
          </Pie>
          <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central" className="font-display fill-[var(--foreground)]" style={{ fontWeight: 900, fontSize: 18 }}>
            {smartFormat(total, y)}
          </text>
          <text x="50%" y="50%" dy={18} textAnchor="middle" dominantBaseline="central" className="font-mono fill-[var(--foreground-dim)]" style={{ fontSize: 9, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
            TOTAL
          </text>
          <Tooltip content={<BrutalistTooltip yKey={y} />} />
          <Legend wrapperStyle={{ fontSize: 10, fontFamily: 'var(--font-mono, monospace)' }} iconSize={8} />
        </PieChart>
      </ResponsiveContainer>
    )
  }

  if (kind === 'line') {
    return (
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={numericData} margin={{ top: 6, right: 6, bottom: 6, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey={x} stroke="var(--foreground-dim)" fontSize={10} />
          <YAxis stroke="var(--foreground-dim)" fontSize={10} width={38} tickFormatter={(v) => smartFormat(v, y)} />
          <Tooltip content={<BrutalistTooltip yKey={y} />} cursor={{ stroke: 'var(--foreground)', strokeWidth: 1, strokeDasharray: '3 3' }} />
          <Line type="monotone" dataKey={y} stroke={CHART_COLORS[0]} strokeWidth={2} dot={{ r: 3 }} isAnimationActive animationDuration={500} />
        </LineChart>
      </ResponsiveContainer>
    )
  }

  if (kind === 'area') {
    return (
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={numericData} margin={{ top: 6, right: 6, bottom: 6, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey={x} stroke="var(--foreground-dim)" fontSize={10} />
          <YAxis stroke="var(--foreground-dim)" fontSize={10} width={38} tickFormatter={(v) => smartFormat(v, y)} />
          <Tooltip content={<BrutalistTooltip yKey={y} />} cursor={{ stroke: 'var(--foreground)', strokeWidth: 1, strokeDasharray: '3 3' }} />
          <Area type="monotone" dataKey={y} stroke={CHART_COLORS[0]} strokeWidth={2} fill={CHART_COLORS[0]} fillOpacity={0.25} isAnimationActive animationDuration={500} />
        </AreaChart>
      </ResponsiveContainer>
    )
  }

  if (kind === 'scatter') {
    return (
      <ResponsiveContainer width="100%" height={200}>
        <ScatterChart margin={{ top: 6, right: 6, bottom: 6, left: 0 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis type="number" dataKey={x} stroke="var(--foreground-dim)" fontSize={10} tickFormatter={(v) => smartFormat(v, x)} />
          <YAxis type="number" dataKey={y} stroke="var(--foreground-dim)" fontSize={10} tickFormatter={(v) => smartFormat(v, y)} />
          <Tooltip content={<BrutalistTooltip yKey={y} />} cursor={{ stroke: 'var(--foreground)', strokeWidth: 1, strokeDasharray: '3 3' }} />
          <Scatter data={numericData} fill={CHART_COLORS[0]} isAnimationActive animationDuration={500} />
        </ScatterChart>
      </ResponsiveContainer>
    )
  }

  // BAR (default)
  const sorted = [...numericData].sort((a, b) => toNumber(b[y]) - toNumber(a[y]))
  const barData = topNWithOther(sorted, x, y, 12)
  const maxVal = barData.reduce((m, r) => Math.max(m, Math.abs(toNumber(r[y]))), 0)
  const showLabels = barData.length <= 14

  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={barData} margin={{ top: 14, right: 6, bottom: 6, left: 0 }}>
        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
        <XAxis
          dataKey={x} stroke="var(--foreground-dim)" fontSize={10} interval={0}
          tickFormatter={(v) => {
            const s = prettyLabel(String(v))
            return s.length > 12 ? s.slice(0, 11) + '…' : s
          }}
        />
        <YAxis stroke="var(--foreground-dim)" fontSize={10} width={38} tickFormatter={(v) => smartFormat(v, y)} />
        <Tooltip content={<BrutalistTooltip yKey={y} />} cursor={{ fill: 'var(--foreground)', fillOpacity: 0.05 }} />
        <Bar
          dataKey={y} radius={[4, 4, 0, 0]} maxBarSize={48}
          isAnimationActive animationDuration={500}
          onClick={(d: unknown) => {
            const entry = d as Record<string, unknown>
            const label = entry?.[x]
            if (onDrill && label !== undefined && label !== 'Other') onDrill(x, String(label))
          }}
          style={{ cursor: onDrill ? 'pointer' : 'default' }}
        >
          {barData.map((row, i) => {
            const v = toNumber(row[y])
            const isOther = (row as Record<string, unknown>).__isOther === true
            const fill = isOther ? 'var(--foreground-dim)' : v < 0 ? '#ff5c39' : CHART_COLORS[0]
            return <Cell key={i} fill={fill} />
          })}
          {showLabels && (
            <LabelList
              dataKey={y} position="top"
              formatter={(v: number) => {
                if (maxVal > 0 && Math.abs(v) / maxVal < 0.06) return ''
                return smartFormat(v, y)
              }}
              style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 10, fontWeight: 700, fill: 'var(--foreground)' }}
            />
          )}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function renderSqlChart(
  kind: ChartKind,
  x: string | null,
  y: string | null,
  result: SqlResult,
) {
  return renderChart(kind, x, y, result)
}

// ===== Sub-chart card =====
function SubChartCard({
  spec, result, question, onEditSql, idx, total, onDelete,
}: {
  spec: AiSqlSpec
  result: SqlResult
  question: string
  onEditSql?: (sql: string) => void
  idx: number
  total: number
  onDelete?: () => void
}) {
  const [showSql, setShowSql] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [copied, setCopied] = useState(false)

  const { applyCrossFilter } = useDataViz()

  const plan = useMemo(
    () => pickChart(result.columns, result.rows, { chart: spec.chart, x: spec.x, y: spec.y }),
    [result.columns, result.rows, spec.chart, spec.x, spec.y],
  )

  // Per sub-chart kind state — initialized from the AI's chosen spec.chart
  const [kind, setKind] = useState<ChartType>(() => {
    const k = (plan.chart || spec.chart) as string
    const allowed: ChartType[] = ['bar', 'line', 'area', 'pie', 'scatter', 'table']
    return (allowed.includes(k as ChartType) ? (k as ChartType) : 'bar')
  })

  const valid = isValidSwitch(kind, result)
  const initialKind = (plan.chart || spec.chart || 'bar') as ChartType
  const fallbackHint = !valid ? `${prettyLabel(initialKind)} fits better` : ''

  const handlePin = () => {
    pinView({
      title: spec.title || question,
      sql: spec.sql,
      chart: plan.chart,
      x: plan.x,
      y: plan.y,
      explanation: spec.explanation,
    })
    setPinned(true)
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(spec.sql)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* ignore */ }
  }

  const handleExportCSV = () => {
    try {
      if (!result.rows || !result.rows.length) {
        alert('No data to export')
        return
      }
      const csv = toCSV(result.columns, result.rows)
      download(slug(spec.title || 'chart') + '.csv', csv, 'text/csv;charset=utf-8;')
    } catch (err) {
      console.error('CSV export error:', err)
      alert('Failed to export CSV. Please try again.')
    }
  }
  
  const handleExportJSON = () => {
    try {
      if (!result.rows || !result.rows.length) {
        alert('No data to export')
        return
      }
      const json = JSON.stringify(result.rows, null, 2)
      download(slug(spec.title || 'chart') + '.json', json, 'application/json;charset=utf-8;')
    } catch (err) {
      console.error('JSON export error:', err)
      alert('Failed to export JSON. Please try again.')
    }
  }
  
  const handleCopyCSV = async () => {
    try {
      if (!result.rows || !result.rows.length) {
        alert('No data to copy')
        return
      }
      const csv = toCSV(result.columns, result.rows)
      await navigator.clipboard.writeText(csv)
      // Show feedback that copy was successful
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch (err) {
      console.error('Copy CSV error:', err)
      alert('Failed to copy to clipboard. Your browser may not support this.')
    }
  }

  // Layout span: 1=full, 3=hero+2 (idx 0 spans 2)
  const spanClass =
    total === 1 ? 'md:col-span-2'
    : total === 3 && idx === 0 ? 'md:col-span-2'
    : ''

  return (
    <div
      data-testid={`ai-sql-subchart-${idx}`}
      className={`bg-[var(--background-3)] border border-[var(--border)] rounded-[var(--radius-2)] p-2 space-y-2 min-w-0 overflow-hidden ${spanClass}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-display font-extrabold text-[14px] text-[var(--foreground)] truncate">{spec.title}</div>
          {spec.explanation && (
            <div className="text-[11.5px] text-[var(--foreground-muted)] mt-1 leading-[1.6]">{spec.explanation}</div>
          )}
          <div className="font-mono text-[9px] text-[var(--foreground-dim)] mt-1 uppercase tracking-[0.14em]">
            {result.rowCount} ROW{result.rowCount === 1 ? '' : 'S'} · {result.elapsedMs.toFixed(0)}MS · {kind}
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <ChartTypeSwitcher value={kind} onChange={setKind} />
          {onDelete && (
            <button
              data-testid={`ai-sql-delete-${idx}`}
              onClick={onDelete}
              aria-label="Delete chart"
              title="Delete chart"
              className="w-7 h-7 inline-flex items-center justify-center border border-[var(--border)] bg-[var(--surface-2)] text-[var(--foreground-dim)] hover:text-[#ff5c39] hover:border-[#ff5c39] transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius)] p-0 relative w-full min-w-0 overflow-hidden">
        {!valid && (
          <span
            data-testid={`ai-sql-fallback-hint-${idx}`}
            className="absolute top-2 right-2 z-10 font-mono text-[10px] uppercase tracking-[0.14em] px-2 py-0.5"
            style={{
              border: '2px solid #ff5c39',
              color: '#ff5c39',
              background: 'var(--surface)',
            }}
          >
            ⚠ {fallbackHint}
          </span>
        )}
        {renderChart(kind, plan.x, plan.y, result, plan.x ? applyCrossFilter : undefined)}
      </div>

      <div>
        <button
          data-testid={`ai-sql-toggle-${idx}`}
          onClick={() => setShowSql((v) => !v)}
          className="font-mono text-[10px] text-[var(--foreground-dim)] hover:text-[var(--c1)] transition-colors"
        >
          {showSql ? '▾' : '▸'} View SQL
        </button>
        {showSql && (
          <pre data-testid={`ai-sql-code-${idx}`} className="mt-2 bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] p-2 font-mono text-[10.5px] text-[var(--foreground-muted)] overflow-x-auto whitespace-pre-wrap break-words">
            {spec.sql}
          </pre>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5 pt-1">
        <button
          data-testid={`ai-sql-pin-${idx}`}
          onClick={handlePin}
          disabled={pinned}
          className="bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-2.5 py-1 font-mono text-[10px] text-[var(--foreground-dim)] hover:border-[var(--c1)] hover:text-[var(--c1)] disabled:opacity-50 transition-colors"
        >
          {pinned ? '✓ Pinned' : '📌 Pin'}
        </button>
        <button
          data-testid={`ai-sql-copy-${idx}`}
          onClick={handleCopy}
          className="bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-2.5 py-1 font-mono text-[10px] text-[var(--foreground-dim)] hover:border-[var(--c1)] hover:text-[var(--c1)] transition-colors"
        >
          {copied ? '✓ Copied' : '📋 Copy SQL'}
        </button>
        {onEditSql && (
          <button
            data-testid={`ai-sql-edit-${idx}`}
            onClick={() => onEditSql(spec.sql)}
            className="bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-2.5 py-1 font-mono text-[10px] text-[var(--foreground-dim)] hover:border-[var(--c1)] hover:text-[var(--c1)] transition-colors"
          >
            ✎ Edit SQL
          </button>
        )}
        <Popover>
          <PopoverTrigger asChild>
            <button
              data-testid="ai-sql-export"
              className="bg-[var(--surface-2)] border border-[var(--border)] rounded-[var(--radius)] px-2.5 py-1 font-mono text-[10px] text-[var(--foreground-dim)] hover:border-[var(--c1)] hover:text-[var(--c1)] transition-colors"
            >
              ⬇ Data
            </button>
          </PopoverTrigger>
          <PopoverContent
            align="end"
            sideOffset={6}
            className="p-0 rounded-none"
            style={{
              width: '200px',
              border: '2px solid #111',
              background: '#f4f4f0',
              boxShadow: '3px 3px 0 0 #111',
            }}
          >
            <div className="flex flex-col">
              <button
                data-testid="ai-sql-export-csv"
                onClick={handleExportCSV}
                className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#111] hover:bg-[#d1ff36] text-left px-3"
                style={{ height: '36px', borderBottom: '2px solid #111', background: 'transparent' }}
              >
                ⬇ CSV
              </button>
              <button
                data-testid="ai-sql-export-json"
                onClick={handleExportJSON}
                className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#111] hover:bg-[#d1ff36] text-left px-3"
                style={{ height: '36px', borderBottom: '2px solid #111', background: 'transparent' }}
              >
                ⬇ JSON
              </button>
              <button
                data-testid="ai-sql-export-copy"
                onClick={handleCopyCSV}
                className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#111] hover:bg-[#d1ff36] text-left px-3"
                style={{ height: '36px', background: 'transparent' }}
              >
                ⧉ COPY CSV
              </button>
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}

export function AiSqlResult({ specs, results, question, onEditSql, onDeleteChart }: AiSqlResultProps) {
  const safeSpecs = specs || []
  const safeResults = results || []
  const total = Math.min(safeSpecs.length, safeResults.length)
  const [hidden, setHidden] = useState<Set<number>>(new Set())

  const visibleIndices = Array.from({ length: total }, (_, i) => i).filter(i => !hidden.has(i))
  if (visibleIndices.length === 0 && total > 0) {
    return (
      <div data-testid="ai-sql-result-empty" className="font-mono text-[11px] text-[var(--foreground-dim)] italic">
        All charts removed.
      </div>
    )
  }

  return (
    <div data-testid="ai-sql-result" className="grid grid-cols-1 md:grid-cols-2 gap-2 w-full min-w-0">
      {visibleIndices.map((i) => (
        <SubChartCard
          key={i}
          idx={i}
          total={visibleIndices.length}
          spec={safeSpecs[i]}
          result={safeResults[i]}
          question={question}
          onEditSql={onEditSql}
          onDelete={() => {
            setHidden(prev => {
              const next = new Set(prev)
              next.add(i)
              if (next.size >= total && onDeleteChart) onDeleteChart(i)
              return next
            })
          }}
        />
      ))}
    </div>
  )
}

export { formatNumber, smartFormat }
