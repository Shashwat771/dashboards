import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { DataRow, ColumnInfo, CHART_COLORS, alpha } from './dataviz-types'

// File Parsing
export async function parseCSV(file: File): Promise<DataRow[]> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true,
      complete: (result) => resolve(result.data as DataRow[]),
      error: (error) => reject(error),
    })
  })
}

export async function parseJSON(file: File): Promise<DataRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        let data = JSON.parse(e.target?.result as string)
        if (!Array.isArray(data)) {
          data = data.data || data.records || data.rows || Object.values(data)[0] || [data]
        }
        resolve(Array.isArray(data) ? data : [])
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(new Error('Read failed'))
    reader.readAsText(file)
  })
}

export async function parseExcel(file: File): Promise<DataRow[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target?.result, { type: 'binary' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        resolve(XLSX.utils.sheet_to_json(ws, { defval: null }) as DataRow[])
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(new Error('Read failed'))
    reader.readAsBinaryString(file)
  })
}

export async function parseFile(file: File): Promise<DataRow[]> {
  const ext = file.name.split('.').pop()?.toLowerCase()
  
  switch (ext) {
    case 'csv':
      return parseCSV(file)
    case 'json':
      return parseJSON(file)
    case 'xlsx':
    case 'xls':
      return parseExcel(file)
    default:
      throw new Error('Unsupported file format. Use CSV, JSON, or Excel.')
  }
}

// Column Analysis
export function analyzeColumns(data: DataRow[]): ColumnInfo {
  const baseKeys = Object.keys(data[0] || {})
  const cols: ColumnInfo = { num: [], cat: [], dt: [], all: baseKeys }
  
  const dateRx = [/date/i, /time/i, /year/i, /month/i, /day/i, /created/i, /updated/i, /period/i, /quarter/i, /week/i, /timestamp/i]
  const idRx = /^(id|_id|transaction.?id|order.?id|cust.?id|row.?id|serial|sr\.?no|s\.?no|index|record.?id)$/i
  
  baseKeys.forEach((k) => {
    const vals = data.map((r) => r[k]).filter((v) => v != null && v !== '')
    const numVals = vals.filter((v) => typeof v === 'number' || (!isNaN(parseFloat(String(v))) && isFinite(Number(v))))
    const numRatio = numVals.length / (vals.length || 1)
    
    const isDateName = dateRx.some((p) => p.test(k))
    const looksDate = vals.some((v) => {
      if (typeof v !== 'string') return false
      const s = v.trim()
      return /^\d{4}[-/\.]\d{1,2}/.test(s) ||
             /^\d{1,2}[-/\.]\d{1,2}[-/\.]\d{4}/.test(s) ||
             /^\d{4}[-/\.]\d{1,2}[-/\.]\d{1,2}/.test(s)
    })
    
    const isIdCol = idRx.test(k.trim()) || (numRatio > 0.9 && numVals.length > 10 && (() => {
      const sorted = [...numVals.map(Number)].sort((a, b) => a - b)
      const isSeq = sorted[sorted.length - 1] - sorted[0] === sorted.length - 1 && sorted[0] >= 1
      const uniqRatio = new Set(numVals).size / numVals.length
      return isSeq && uniqRatio > 0.98
    })())
    
    if (isDateName || looksDate) {
      cols.dt.push(k)
    } else if (isIdCol) {
      cols.cat.push(k)
    } else if (numRatio > 0.7) {
      cols.num.push(k)
    } else {
      cols.cat.push(k)
    }
  })
  
  // Sort numeric cols: financial value metrics first (revenue/profit/sales),
  // then general numeric metrics, then pure counts/quantities.
  // Using a 3-tier weight avoids the issue where all matching columns get the
  // same score and the first column in CSV order (often "quantity") ends up
  // as the primary metric used for category rankings.
  const valueTierRx = /revenue|profit|sales|income|earning|turnover|gmv|amount|proceeds/i
  const metricTierRx = /price|cost|unit|qty|quantity|count|total|rating|score|age|value/i
  const colWeight = (c: string) => valueTierRx.test(c) ? 2 : metricTierRx.test(c) ? 1 : 0
  cols.num.sort((a, b) => colWeight(b) - colWeight(a))
  
  return cols
}

// Data Helpers
export const getNum = (cols: ColumnInfo, i = 0): string => cols.num[i] || cols.all[cols.all.length - 1]
export const getCat = (cols: ColumnInfo, i = 0): string => cols.cat[i] || cols.dt[0] || cols.all[0]
export const getDate = (cols: ColumnInfo): string => cols.dt[0] || cols.cat[0] || cols.all[0]

export function groupBy(data: DataRow[], col: string): Record<string, DataRow[]> {
  const g: Record<string, DataRow[]> = {}
  data.forEach((row) => {
    const k = row[col] != null ? String(row[col]) : '(blank)'
    if (!g[k]) g[k] = []
    g[k].push(row)
  })
  return g
}

export const sumCol = (rows: DataRow[], col: string): number =>
  rows.reduce((s, r) => s + (parseFloat(String(r[col])) || 0), 0)

export const avgCol = (rows: DataRow[], col: string): number => {
  const v = rows.map((r) => parseFloat(String(r[col]))).filter((x) => !isNaN(x))
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0
}

export const minCol = (rows: DataRow[], col: string): number => {
  const v = rows.map((r) => parseFloat(String(r[col]))).filter((x) => !isNaN(x))
  if (!v.length) return 0
  let min = v[0]
  for (let i = 1; i < v.length; i++) {
    if (v[i] < min) min = v[i]
  }
  return min
}

export const maxCol = (rows: DataRow[], col: string): number => {
  const v = rows.map((r) => parseFloat(String(r[col]))).filter((x) => !isNaN(x))
  if (!v.length) return 0
  let max = v[0]
  for (let i = 1; i < v.length; i++) {
    if (v[i] > max) max = v[i]
  }
  return max
}

export const medianCol = (rows: DataRow[], col: string): number => {
  const v = rows.map((r) => parseFloat(String(r[col]))).filter((x) => !isNaN(x)).sort((a, b) => a - b)
  return v.length ? v[Math.floor(v.length / 2)] : 0
}

export const stdCol = (rows: DataRow[], col: string): number => {
  const v = rows.map((r) => parseFloat(String(r[col]))).filter((x) => !isNaN(x))
  if (!v.length) return 0
  const m = v.reduce((a, b) => a + b, 0) / v.length
  return Math.sqrt(v.reduce((s, x) => s + Math.pow(x - m, 2), 0) / v.length)
}

export const countNonNull = (rows: DataRow[], col: string): number =>
  rows.filter((r) => r[col] != null && r[col] !== '').length

// Number Formatting
export function safeFixed(n: number, d: number): string {
  try {
    const v = Number(n)
    if (!isFinite(v) || isNaN(v)) return '0'
    const digits = Math.max(0, Math.min(20, Math.floor(d) || 0))
    return v.toFixed(digits)
  } catch {
    return '0'
  }
}

export function fmtNum(n: number | null | undefined): string {
  const v = Number(n)
  if (n === null || n === undefined || isNaN(v) || !isFinite(v)) return '—'
  const abs = Math.abs(v)
  if (abs >= 1e9) return safeFixed(v / 1e9, 1) + 'B'
  if (abs >= 1e6) return safeFixed(v / 1e6, 1) + 'M'
  if (abs >= 1e3) return safeFixed(v / 1e3, 1) + 'K'
  return Number.isInteger(v) ? String(v) : safeFixed(v, 2)
}

// Top N calculation
export function topN(
  grouped: Record<string, DataRow[]>,
  col: string,
  n = 12,
  agg: 'sum' | 'count' = 'sum'
): { label: string; value: number }[] {
  return Object.entries(grouped)
    .map(([k, rows]) => ({
      label: k,
      value: agg === 'sum' ? sumCol(rows, col) : rows.length,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, n)
}

// Pearson Correlation
export function pearson(xs: number[], ys: number[]): number {
  const n = xs.length
  if (!n) return 0
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let num = 0, dx2 = 0, dy2 = 0
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx
    const b = ys[i] - my
    num += a * b
    dx2 += a * a
    dy2 += b * b
  }
  return dx2 && dy2 ? num / Math.sqrt(dx2 * dy2) : 0
}

// Outlier Detection
export function detectOutliers(data: DataRow[], col: string): { lo: number; hi: number; count: number } {
  const vals = data.map((r) => parseFloat(String(r[col]))).filter((x) => !isNaN(x)).sort((a, b) => a - b)
  if (!vals.length) return { lo: 0, hi: 0, count: 0 }
  
  const q1 = vals[Math.floor(vals.length * 0.25)]
  const q3 = vals[Math.floor(vals.length * 0.75)]
  const iqr = q3 - q1
  const lo = q1 - 1.5 * iqr
  const hi = q3 + 1.5 * iqr
  const count = vals.filter((v) => v < lo || v > hi).length
  
  return { lo, hi, count }
}

// Remove outliers from data
export function filterOutliers(data: DataRow[], col: string): DataRow[] {
  const { lo, hi } = detectOutliers(data, col)
  return data.filter((r) => {
    const v = parseFloat(String(r[col]))
    return isNaN(v) || (v >= lo && v <= hi)
  })
}

// Chart gradient helper
export function createGradient(
  ctx: CanvasRenderingContext2D,
  color: string,
  a1 = 0.4,
  a2 = 0.02
): CanvasGradient {
  const g = ctx.createLinearGradient(0, 0, 0, ctx.canvas.height)
  g.addColorStop(0, alpha(color, a1))
  g.addColorStop(1, alpha(color, a2))
  return g
}

// Get chart colors
export const getChartColor = (index: number): string => CHART_COLORS[index % CHART_COLORS.length]

// Export to CSV
export function exportToCSV(data: DataRow[], filename: string): void {
  const csv = Papa.unparse(data)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  URL.revokeObjectURL(link.href)
}
