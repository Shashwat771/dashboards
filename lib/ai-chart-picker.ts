// Picks the best chart type from an SQL result shape when the AI's choice is unusable.

import type { ChartKind } from './ai-sql-generator'

export interface ChartPlan {
  chart: ChartKind
  x: string | null
  y: string | null
}

function isNumeric(v: unknown): boolean {
  if (typeof v === 'number') return Number.isFinite(v)
  if (typeof v === 'string' && v.trim() !== '' && !isNaN(Number(v))) return true
  return false
}

function looksLikeDate(v: unknown): boolean {
  if (v instanceof Date) return true
  if (typeof v !== 'string') return false
  return /^\d{4}-\d{2}(-\d{2})?/.test(v)
}

export function pickChart(
  columns: string[],
  rows: Record<string, unknown>[],
  preferred?: { chart?: ChartKind; x?: string | null; y?: string | null }
): ChartPlan {
  if (!rows.length || !columns.length) {
    return { chart: 'table', x: null, y: null }
  }

  // Column type detection from the first non-null row per column.
  const numericCols: string[] = []
  const textCols: string[] = []
  const dateCols: string[] = []
  for (const c of columns) {
    const sample = rows.map((r) => r[c]).find((v) => v !== null && v !== undefined)
    if (looksLikeDate(sample)) dateCols.push(c)
    else if (isNumeric(sample)) numericCols.push(c)
    else textCols.push(c)
  }

  // Honor AI's pick if both x & y exist in the result.
  if (preferred?.chart && preferred.chart !== 'table') {
    const x = preferred.x && columns.includes(preferred.x) ? preferred.x : null
    const y = preferred.y && columns.includes(preferred.y) ? preferred.y : null
    if ((preferred.chart === 'kpi' && rows.length === 1 && numericCols.length) || (x && y)) {
      return { chart: preferred.chart, x, y }
    }
  }

  // Single-value result → KPI card.
  if (rows.length === 1 && columns.length === 1 && numericCols.length === 1) {
    return { chart: 'kpi', x: null, y: numericCols[0] }
  }

  // 1 date + 1 number → line.
  if (dateCols.length === 1 && numericCols.length >= 1) {
    return { chart: 'line', x: dateCols[0], y: numericCols[0] }
  }

  // 1 text + 1 number → bar (or pie if small distinct count).
  if (textCols.length === 1 && numericCols.length >= 1) {
    return {
      chart: rows.length <= 6 ? 'pie' : 'bar',
      x: textCols[0],
      y: numericCols[0],
    }
  }

  // 2 numeric → scatter.
  if (numericCols.length >= 2 && textCols.length === 0 && dateCols.length === 0) {
    return { chart: 'scatter', x: numericCols[0], y: numericCols[1] }
  }

  return { chart: 'table', x: null, y: null }
}
