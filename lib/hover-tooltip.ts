// Sub-5ms DOM-only tooltip renderer + global Chart.js plugin.
// Single shared <div> mounted under <body>. RAF-throttled.

import type { Chart, Plugin } from 'chart.js'
import { lookupHoverContext, type HoverContext } from './hover-context'
import { getTipLang, tipStrings, type TipLang } from './i18n-tooltip'

const TIP_ID = 'dataviz-hover-tip'
const HOST_ATTR = 'data-dv-hover-id'

let tipEl: HTMLDivElement | null = null
let raf = 0
let lastInner = ''
let lastX = -1
let lastY = -1
let visible = false

function ensureTipEl(): HTMLDivElement | null {
  if (typeof document === 'undefined') return null
  if (tipEl && document.body.contains(tipEl)) return tipEl
  tipEl = document.getElementById(TIP_ID) as HTMLDivElement | null
  if (!tipEl) {
    tipEl = document.createElement('div')
    tipEl.id = TIP_ID
    tipEl.setAttribute('role', 'tooltip')
    tipEl.setAttribute('aria-hidden', 'true')
    tipEl.style.cssText = [
      'position:fixed',
      'top:0',
      'left:0',
      'pointer-events:none',
      'z-index:99999',
      'opacity:0',
      'transform:translate3d(-9999px,-9999px,0) scale(.96)',
      'transition:opacity .12s ease-out, transform .12s ease-out',
      'will-change:transform,opacity',
      'font-family:var(--font-sans), system-ui, sans-serif',
      'font-size:12px',
      'line-height:1.45',
      'color:var(--foreground, #111)',
      'background:var(--surface, #fff)',
      'border:2px solid var(--foreground, #111)',
      'box-shadow:4px 4px 0 0 var(--foreground, #111)',
      'min-width:200px',
      'max-width:300px',
      'padding:0',
      'font-feature-settings:"tnum" 1, "lnum" 1',
    ].join(';')
    document.body.appendChild(tipEl)
  }
  return tipEl
}

function fmtSigned(n: number, fmt: (v: number) => string): string {
  if (!Number.isFinite(n)) return '—'
  return (n >= 0 ? '+' : '') + fmt(n)
}

function color(positive: boolean | null): string {
  if (positive === null) return 'var(--foreground, #111)'
  return positive ? '#0a8f4a' : '#ff5c39'
}

function row(label: string, value: string, accentColor?: string): string {
  return (
    `<div style="display:flex;justify-content:space-between;gap:12px;padding:3px 12px;">` +
    `<span style="opacity:.7;text-transform:uppercase;font-size:9.5px;letter-spacing:.08em;font-family:var(--font-mono),monospace;">${label}</span>` +
    `<span style="font-weight:700;color:${accentColor || 'inherit'};">${value}</span>` +
    `</div>`
  )
}

function buildHTML(
  ctx: HoverContext,
  index: number,
  accent: string,
  lang: TipLang,
  datasetLabel?: string,
): string {
  const T = tipStrings(lang)
  const i = index
  const label = ctx.labels[i] ?? `#${i + 1}`
  const value = ctx.values[i] ?? 0
  const fmt = ctx.fmt
  const n = ctx.values.length

  const rank = ctx.rankByIndex[i]
  const sharePct = ctx.total > 0 ? (value / ctx.total) * 100 : 0
  const vsAvgPct = ctx.avg > 0 ? ((value - ctx.avg) / ctx.avg) * 100 : 0
  const vsMedPct = ctx.median > 0 ? ((value - ctx.median) / ctx.median) * 100 : 0
  const z = ctx.zScoreByIndex[i] ?? 0
  const isOutlier = Math.abs(z) > 2.5
  const isTop3 = rank > 0 && rank <= 3
  const isLine =
    ctx.chartType === 'line' ||
    ctx.chartType === 'area' ||
    ctx.chartType === 'timeline' ||
    ctx.chartType === 'time-series'
  const isPie = ctx.chartType === 'pie' || ctx.chartType === 'doughnut' || ctx.chartType === 'donut'

  // Header
  const badges: string[] = []
  if (isTop3) badges.push(`<span style="background:#f5c542;color:#111;border:1.5px solid #111;padding:1px 5px;font-size:9px;font-weight:800;letter-spacing:.06em;">★ ${T.topBadge}-${rank}</span>`)
  if (isOutlier) badges.push(`<span style="background:#ec4899;color:#fff;border:1.5px solid #111;padding:1px 5px;font-size:9px;font-weight:800;letter-spacing:.06em;">⚠ ${T.outlier}</span>`)

  const head =
    `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px 6px;border-bottom:1.5px solid var(--foreground,#111);">` +
    `<div style="display:flex;align-items:center;gap:7px;min-width:0;">` +
    `<span style="width:8px;height:8px;background:${accent};border:1.5px solid var(--foreground,#111);flex-shrink:0;"></span>` +
    `<span style="font-weight:800;text-transform:uppercase;letter-spacing:.04em;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHTML(label)}</span>` +
    `</div>` +
    `<span style="font-family:var(--font-mono),monospace;font-size:9.5px;font-weight:700;border:1.5px solid var(--foreground,#111);padding:1px 5px;background:var(--background,#fafaf7);white-space:nowrap;">#${rank} / ${n}</span>` +
    `</div>`

  const badgeRow = badges.length
    ? `<div style="display:flex;gap:4px;padding:6px 12px 0;flex-wrap:wrap;">${badges.join('')}</div>`
    : ''

  // Body
  const rows: string[] = []
  const metricLabel = (datasetLabel || ctx.yLabel || 'Value').toString()
  rows.push(row(metricLabel, fmt(value), accent))
  rows.push(row(T.share, sharePct.toFixed(1) + '%'))

  if (Number.isFinite(vsAvgPct) && ctx.avg !== 0) {
    const sign = vsAvgPct >= 0 ? '▲' : '▼'
    const c = color(vsAvgPct >= 0)
    rows.push(row(T.vsAvg, `<span style="color:${c}">${sign} ${fmtSigned(vsAvgPct, (v) => v.toFixed(1) + '%')}</span>`))
  }
  if (Number.isFinite(vsMedPct) && ctx.median !== 0 && !isPie) {
    const sign = vsMedPct >= 0 ? '▲' : '▼'
    const c = color(vsMedPct >= 0)
    rows.push(row(T.vsMedian, `<span style="color:${c}">${sign} ${fmtSigned(vsMedPct, (v) => v.toFixed(1) + '%')}</span>`))
  }

  // vs Next ranked (skip if this is last)
  const nextV = ctx.nextValueByIndex[i]
  const nextL = ctx.nextLabelByIndex[i]
  if (rank < n && nextV > 0 && value > 0 && !isPie && !isLine) {
    const ratio = value / nextV
    rows.push(row(T.vsNext, `${ratio.toFixed(2)}× ${escapeHTML(nextL || '')}`))
  }

  // Gap from #1 (only if not #1)
  if (rank > 1 && !isPie && !isLine) {
    const top = ctx.values[ctx.rankByIndex.indexOf(1)]
    if (typeof top === 'number') {
      rows.push(row(T.gapFromTop, `−${fmt(top - value)}`))
    }
  }

  // Pareto-style cumulative (always available for ranked things)
  if (!isLine && !isPie && rank > 1) {
    rows.push(row(T.cumulative, ctx.cumPctByIndex[i].toFixed(1) + '% ' + T.ofTotal))
  }

  // Line / time-series specific
  if (isLine) {
    if (i > 0) {
      const d = ctx.deltaByIndex[i]
      const dp = ctx.deltaPctByIndex[i]
      const sign = d >= 0 ? '↗' : '↘'
      const c = color(d >= 0)
      const dpStr = Number.isFinite(dp) && dp !== 0 ? ` (${fmtSigned(dp, (v) => v.toFixed(1) + '%')})` : ''
      rows.push(row(T.delta, `<span style="color:${c}">${sign} ${fmtSigned(d, fmt)}${dpStr}</span>`))
    }
    rows.push(row(T.rolling, fmt(ctx.rollingByIndex[i])))
    if (Math.abs(z) > 1.5) {
      rows.push(row(T.zscore, fmtSigned(z, (v) => v.toFixed(2))))
    }
    const streak = ctx.streakByIndex[i]
    if (Math.abs(streak) >= 3) {
      const word = streak > 0 ? T.inc : T.dec
      rows.push(row(T.streak, `${Math.abs(streak)} ${T.consecutive} ${word}`))
    }
  }

  const body = `<div style="padding:6px 0 8px;">${rows.join('')}</div>`
  return head + badgeRow + body
}

function escapeHTML(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function hide(): void {
  const el = ensureTipEl()
  if (!el || !visible) return
  visible = false
  el.style.opacity = '0'
  el.style.transform = 'translate3d(-9999px,-9999px,0) scale(.96)'
  el.setAttribute('aria-hidden', 'true')
}

function showAt(html: string, x: number, y: number): void {
  const el = ensureTipEl()
  if (!el) return
  if (html !== lastInner) {
    el.innerHTML = html
    lastInner = html
  }
  // Smart placement: flip if near viewport edges
  const vw = window.innerWidth
  const vh = window.innerHeight
  const rect = el.getBoundingClientRect()
  const w = rect.width || 240
  const h = rect.height || 140
  let px = x + 14
  let py = y + 14
  if (px + w + 8 > vw) px = x - w - 14
  if (py + h + 8 > vh) py = y - h - 14
  if (px < 4) px = 4
  if (py < 4) py = 4

  if (!visible) {
    visible = true
    el.setAttribute('aria-hidden', 'false')
  }
  lastX = px
  lastY = py
  el.style.transform = `translate3d(${px}px, ${py}px, 0) scale(1)`
  el.style.opacity = '1'
}

function scheduleShow(html: string, x: number, y: number): void {
  if (raf) cancelAnimationFrame(raf)
  raf = requestAnimationFrame(() => {
    raf = 0
    showAt(html, x, y)
  })
}

function findHostId(canvas: HTMLCanvasElement | null | undefined): string | null {
  if (!canvas) return null
  let el: HTMLElement | null = canvas as HTMLElement
  while (el) {
    if (el.hasAttribute && el.hasAttribute(HOST_ATTR)) {
      return el.getAttribute(HOST_ATTR)
    }
    el = el.parentElement
  }
  return null
}

// ─────────────────────────────────────────────────────────────────────
// Global Chart.js plugin
// Hooks `afterEvent` on every chart, replaces default tooltip behavior
// for charts that have explainData registered. Charts without a
// data-dv-hover-id fall back to Chart.js's native tooltip.
// ─────────────────────────────────────────────────────────────────────
export const HoverTooltipPlugin: Plugin = {
  id: 'dvHoverTooltip',

  // Suppress the built-in tooltip ONLY for charts that have our custom hover context.
  // This lets charts without explainData still show the native Chart.js tooltip.
  beforeTooltipDraw(chart: Chart, args: { cancelable: boolean }) {
    const canvas = chart.canvas as HTMLCanvasElement | undefined
    const id = findHostId(canvas)
    if (id) {
      // This chart uses our custom DOM tooltip — block the built-in one.
      if (args.cancelable) return false
    }
    // No hover-id → allow Chart.js native tooltip to render normally.
  },

  afterEvent(chart: Chart, args) {
    const ev = args?.event
    if (!ev) return
    const type = (ev as { type?: string }).type
    if (type === 'mouseout' || type === 'mouseleave') {
      hide()
      return
    }
    if (type !== 'mousemove') return

    const canvas = chart.canvas as HTMLCanvasElement | undefined
    const id = findHostId(canvas)
    if (!id) {
      // This chart doesn't have a custom hover context.
      // Hide our custom tooltip in case it was visible from a previous chart,
      // then return so Chart.js's built-in tooltip can function normally.
      hide()
      return
    }
    const found = lookupHoverContext(id)
    if (!found) {
      hide()
      return
    }

    // Find nearest element under the cursor
    const elements = chart.getElementsAtEventForMode(
      ev as unknown as Event,
      'nearest',
      { intersect: false },
      true,
    )
    if (!elements.length) {
      hide()
      return
    }
    const el = elements[0]
    const idx = el.index
    if (typeof idx !== 'number' || idx < 0) {
      hide()
      return
    }
    const ctx = found.ctx
    if (idx >= ctx.values.length) {
      hide()
      return
    }

    // Pull dataset label if multi-dataset chart
    const ds = chart.data?.datasets?.[el.datasetIndex || 0]
    const datasetLabel = ds && typeof ds.label === 'string' ? ds.label : undefined

    const lang = getTipLang()
    const html = buildHTML(ctx, idx, found.accent, lang, datasetLabel)

    // Position: native event clientX/Y
    const ne = (ev as unknown as { native?: MouseEvent }).native
    const cx = ne?.clientX ?? (ev as unknown as { x?: number }).x ?? 0
    const cy = ne?.clientY ?? (ev as unknown as { y?: number }).y ?? 0
    scheduleShow(html, cx, cy)
  },
}

export function hideHoverTooltip(): void {
  hide()
}

export { lastX, lastY }
