// DataViz Studio Types

export interface DataRow {
  [key: string]: string | number | null | undefined
}

export interface ColumnInfo {
  num: string[]      // Numeric columns
  cat: string[]      // Categorical columns  
  dt: string[]       // Date/time columns
  all: string[]      // All columns
}

export interface FilterState {
  [column: string]: string | undefined
}

export interface CrossFilter {
  active: boolean
  col: string | null
  val: string | null
}

export interface TableSort {
  col: string | null
  dir: 1 | -1
}

export interface KPIData {
  label: string
  value: string
  sub: string
  color: string
}

export interface ChartData {
  label: string
  value: number
}

export interface InsightData {
  type: 'pos' | 'warn' | 'info' | 'crit'
  head: string
  text: string
}

export interface Milestone {
  id: string
  date: string
  label: string
  color: string
}

export interface CustomColumn {
  name: string
  formula: string
}

export interface CorrelationPair {
  a: string
  b: string
  r: number
}

export type DashboardTab = 
  | 'summary'
  | 'overview'
  | 'trends'
  | 'segments'
  | 'statistics'
  | 'correlations'
  | 'rankings'
  | 'explorer'
  | 'timeline'
  | 'custom-views'
  | 'ai-studio'

export const DASHBOARD_TABS: { id: DashboardTab; label: string; icon: string }[] = [
  { id: 'summary', label: 'Summary', icon: '∑' },
  { id: 'overview', label: 'Overview', icon: '◈' },
  { id: 'trends', label: 'Trends', icon: '↗' },
  { id: 'segments', label: 'Segments', icon: '⊞' },
  { id: 'statistics', label: 'Statistics', icon: '◉' },
  { id: 'correlations', label: 'Correlations', icon: '⬡' },
  { id: 'rankings', label: 'Rankings', icon: '🏆' },
  { id: 'explorer', label: 'Explorer', icon: '⊕' },
  { id: 'timeline', label: 'Timeline', icon: '📅' },
  { id: 'custom-views', label: 'My Views', icon: '📌' },
  { id: 'ai-studio', label: 'AI Studio', icon: '🤖' },
]

export const CHART_COLORS = [
  '#5b8dee', '#f2506a', '#2dd4aa', '#f5c542', 
  '#9b7ff4', '#f97316', '#22d3ee', '#e879f9',
  '#86efac', '#fde68a', '#818cf8', '#34d399'
]

export const alpha = (hex: string, a: number): string => {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return `rgba(${r},${g},${b},${a})`
}
