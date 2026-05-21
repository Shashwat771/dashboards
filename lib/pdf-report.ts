/**
 * Branded PDF Report builder for DataViz Studio
 * - Cover page (filename, row count, applied filters, generation date, logo)
 * - Auto Table of Contents with page numbers
 * - AI Executive Summary (Gemini) page
 * - One page per dashboard tab (loop through all 9)
 * - KPIs as styled vector boxes (not screenshots)
 * - Light/Dark theme matched to current toggle
 * - Page numbers + branded footer
 */

import jsPDF from "jspdf"
import { ColumnInfo, DataRow, FilterState, DashboardTab, DASHBOARD_TABS } from "./dataviz-types"
import {
  avgCol,
  countNonNull,
  detectOutliers,
  fmtNum,
  getCat,
  getDate,
  getNum,
  groupBy,
  maxCol,
  medianCol,
  minCol,
  pearson,
  stdCol,
  sumCol,
  topN,
} from "./dataviz-utils"

// ---------- Theme ----------

export interface PdfTheme {
  bg: [number, number, number]
  surface: [number, number, number]
  surface2: [number, number, number]
  border: [number, number, number]
  text: [number, number, number]
  textMuted: [number, number, number]
  textDim: [number, number, number]
  accent: [number, number, number]
  accentSoft: [number, number, number]
  kpiPalette: [number, number, number][]
}

const DARK_THEME: PdfTheme = {
  bg: [4, 5, 10],
  surface: [13, 15, 23],
  surface2: [22, 25, 36],
  border: [255, 255, 255],
  text: [240, 244, 252],
  textMuted: [170, 180, 200],
  textDim: [110, 120, 145],
  accent: [124, 58, 237],
  accentSoft: [167, 139, 250],
  kpiPalette: [
    [91, 141, 238],
    [242, 80, 106],
    [45, 212, 170],
    [245, 197, 66],
    [155, 127, 244],
    [249, 115, 22],
    [34, 211, 238],
    [232, 121, 249],
  ],
}

const LIGHT_THEME: PdfTheme = {
  bg: [248, 249, 252],
  surface: [255, 255, 255],
  surface2: [243, 245, 250],
  border: [80, 80, 80],
  text: [20, 24, 36],
  textMuted: [85, 95, 115],
  textDim: [130, 140, 160],
  accent: [109, 40, 217],
  accentSoft: [124, 58, 237],
  kpiPalette: [
    [59, 109, 214],
    [220, 50, 78],
    [16, 165, 130],
    [202, 152, 18],
    [124, 96, 220],
    [222, 88, 12],
    [10, 168, 195],
    [200, 80, 220],
  ],
}

export const getPdfTheme = (isLight: boolean): PdfTheme => (isLight ? LIGHT_THEME : DARK_THEME)

// ---------- KPI computation per dashboard tab ----------

export interface ReportKpi {
  label: string
  value: string
  sub: string
  colorIdx: number
}

export function computeKpisForTab(
  tab: DashboardTab,
  data: DataRow[],
  columns: ColumnInfo
): ReportKpi[] {
  const nc = columns.num.length ? getNum(columns, 0) : null
  const cc = columns.cat.length ? getCat(columns, 0) : null
  const dc = columns.dt.length ? getDate(columns) : null

  const rows = data.length

  switch (tab) {
    case "summary": {
      const completeness =
        columns.all.length === 0 || data.length === 0
          ? 0
          : Math.round(
              (columns.all.reduce((s, c) => s + countNonNull(data, c) / data.length, 0) /
                columns.all.length) *
                100
            )
      return [
        { label: "Total Records", value: rows.toLocaleString(), sub: "rows analysed", colorIdx: 0 },
        {
          label: nc ? `Sum of ${nc}` : "Primary metric",
          value: nc ? fmtNum(sumCol(data, nc)) : "—",
          sub: "grand total",
          colorIdx: 1,
        },
        {
          label: nc ? `Avg ${nc}` : "Average",
          value: nc ? fmtNum(avgCol(data, nc)) : "—",
          sub: "mean of metric",
          colorIdx: 2,
        },
        {
          label: "Completeness",
          value: `${completeness}%`,
          sub: `${columns.all.length} columns`,
          colorIdx: 3,
        },
      ]
    }
    case "overview":
      return [
        { label: "Records", value: rows.toLocaleString(), sub: "in current view", colorIdx: 0 },
        {
          label: "Numeric Cols",
          value: String(columns.num.length),
          sub: "metrics available",
          colorIdx: 1,
        },
        {
          label: "Categorical",
          value: String(columns.cat.length),
          sub: "dimensions",
          colorIdx: 2,
        },
        { label: "Date Cols", value: String(columns.dt.length), sub: "time fields", colorIdx: 3 },
      ]
    case "trends": {
      const ncSum = nc ? sumCol(data, nc) : 0
      const ncAvg = nc ? avgCol(data, nc) : 0
      let span = "—"
      if (dc && data.length) {
        const dates = data
          .map((r) => new Date(String(r[dc])).getTime())
          .filter((t) => !isNaN(t))
          .sort((a, b) => a - b)
        if (dates.length > 1) {
          const days = Math.round((dates[dates.length - 1] - dates[0]) / (1000 * 60 * 60 * 24))
          span = `${days} days`
        }
      }
      return [
        { label: "Records", value: rows.toLocaleString(), sub: "data points", colorIdx: 0 },
        { label: "Date Span", value: span, sub: dc ?? "no date column", colorIdx: 1 },
        {
          label: nc ? `Total ${nc}` : "Total",
          value: nc ? fmtNum(ncSum) : "—",
          sub: "over period",
          colorIdx: 2,
        },
        {
          label: nc ? `Avg ${nc}` : "Average",
          value: nc ? fmtNum(ncAvg) : "—",
          sub: "per record",
          colorIdx: 3,
        },
      ]
    }
    case "segments": {
      if (!cc) {
        return [
          { label: "Records", value: rows.toLocaleString(), sub: "rows", colorIdx: 0 },
          { label: "Segments", value: "0", sub: "no categorical col", colorIdx: 1 },
          { label: "Top Segment", value: "—", sub: "—", colorIdx: 2 },
          { label: "Top Share", value: "—", sub: "—", colorIdx: 3 },
        ]
      }
      const grouped = groupBy(data, cc)
      const buckets = Object.entries(grouped)
        .map(([k, rs]) => ({ label: k, count: rs.length }))
        .sort((a, b) => b.count - a.count)
      const top = buckets[0]
      const share = top && rows ? ((top.count / rows) * 100).toFixed(1) : "0"
      return [
        { label: "Records", value: rows.toLocaleString(), sub: "rows", colorIdx: 0 },
        { label: "Segments", value: String(buckets.length), sub: `by ${cc}`, colorIdx: 1 },
        {
          label: "Top Segment",
          value: top ? top.label.slice(0, 16) : "—",
          sub: top ? `${top.count.toLocaleString()} rows` : "—",
          colorIdx: 2,
        },
        { label: "Top Share", value: `${share}%`, sub: "of dataset", colorIdx: 3 },
      ]
    }
    case "statistics": {
      return [
        {
          label: "Numeric Cols",
          value: String(columns.num.length),
          sub: "tracked metrics",
          colorIdx: 0,
        },
        {
          label: nc ? `${nc} Median` : "Median",
          value: nc ? fmtNum(medianCol(data, nc)) : "—",
          sub: "central value",
          colorIdx: 1,
        },
        {
          label: nc ? `${nc} Std Dev` : "Std Dev",
          value: nc ? fmtNum(stdCol(data, nc)) : "—",
          sub: "spread",
          colorIdx: 2,
        },
        {
          label: nc ? `${nc} Range` : "Range",
          value: nc ? `${fmtNum(minCol(data, nc))} → ${fmtNum(maxCol(data, nc))}` : "—",
          sub: "min → max",
          colorIdx: 3,
        },
      ]
    }
    case "correlations": {
      const nums = columns.num.slice(0, 6)
      let strongest = { a: "", b: "", r: 0 }
      for (let i = 0; i < nums.length; i++) {
        for (let j = i + 1; j < nums.length; j++) {
          const xs = data.map((r) => parseFloat(String(r[nums[i]])))
          const ys = data.map((r) => parseFloat(String(r[nums[j]])))
          const filt = xs
            .map((x, k) => [x, ys[k]] as [number, number])
            .filter(([x, y]) => !isNaN(x) && !isNaN(y))
          if (!filt.length) continue
          const r = pearson(
            filt.map(([x]) => x),
            filt.map(([, y]) => y)
          )
          if (Math.abs(r) > Math.abs(strongest.r)) strongest = { a: nums[i], b: nums[j], r }
        }
      }
      const pairs = (nums.length * (nums.length - 1)) / 2
      return [
        { label: "Pairs Analysed", value: String(pairs), sub: "numeric pairs", colorIdx: 0 },
        {
          label: "Strongest |r|",
          value: strongest.r ? Math.abs(strongest.r).toFixed(3) : "—",
          sub: strongest.r > 0 ? "positive" : strongest.r < 0 ? "negative" : "—",
          colorIdx: 1,
        },
        {
          label: "Pair A",
          value: strongest.a ? strongest.a.slice(0, 14) : "—",
          sub: "first variable",
          colorIdx: 2,
        },
        {
          label: "Pair B",
          value: strongest.b ? strongest.b.slice(0, 14) : "—",
          sub: "second variable",
          colorIdx: 3,
        },
      ]
    }
    case "rankings": {
      if (!cc || !nc) {
        return [
          { label: "Records", value: rows.toLocaleString(), sub: "rows", colorIdx: 0 },
          { label: "Top Item", value: "—", sub: "—", colorIdx: 1 },
          { label: "Bottom Item", value: "—", sub: "—", colorIdx: 2 },
          { label: "Range", value: "—", sub: "—", colorIdx: 3 },
        ]
      }
      const grouped = groupBy(data, cc)
      const ranked = topN(grouped, nc, 100, "sum")
      const top = ranked[0]
      const bot = ranked[ranked.length - 1]
      return [
        {
          label: "Top Item",
          value: top ? top.label.slice(0, 16) : "—",
          sub: top ? fmtNum(top.value) : "—",
          colorIdx: 0,
        },
        {
          label: "Bottom Item",
          value: bot ? bot.label.slice(0, 16) : "—",
          sub: bot ? fmtNum(bot.value) : "—",
          colorIdx: 1,
        },
        { label: "Items Ranked", value: String(ranked.length), sub: `by ${nc}`, colorIdx: 2 },
        {
          label: "Spread",
          value: top && bot ? fmtNum(top.value - bot.value) : "—",
          sub: "top − bottom",
          colorIdx: 3,
        },
      ]
    }
    case "explorer": {
      const outliers = nc ? detectOutliers(data, nc) : { count: 0 }
      return [
        { label: "Rows", value: rows.toLocaleString(), sub: "in view", colorIdx: 0 },
        { label: "Columns", value: String(columns.all.length), sub: "all fields", colorIdx: 1 },
        {
          label: "Outliers",
          value: nc ? String(outliers.count) : "—",
          sub: nc ? `in ${nc}` : "—",
          colorIdx: 2,
        },
        {
          label: "Unique Cats",
          value: cc ? String(new Set(data.map((r) => r[cc])).size) : "—",
          sub: cc ?? "—",
          colorIdx: 3,
        },
      ]
    }
    case "timeline": {
      let firstDate = "—"
      let lastDate = "—"
      let span = "—"
      if (dc && data.length) {
        const dates = data
          .map((r) => new Date(String(r[dc])).getTime())
          .filter((t) => !isNaN(t))
          .sort((a, b) => a - b)
        if (dates.length) {
          firstDate = new Date(dates[0]).toISOString().slice(0, 10)
          lastDate = new Date(dates[dates.length - 1]).toISOString().slice(0, 10)
          const days = Math.round((dates[dates.length - 1] - dates[0]) / (1000 * 60 * 60 * 24))
          span = `${days} days`
        }
      }
      return [
        { label: "Events", value: rows.toLocaleString(), sub: "data points", colorIdx: 0 },
        { label: "Start", value: firstDate, sub: "earliest", colorIdx: 1 },
        { label: "End", value: lastDate, sub: "latest", colorIdx: 2 },
        { label: "Duration", value: span, sub: "covered period", colorIdx: 3 },
      ]
    }
    default:
      return [
        { label: "Records", value: rows.toLocaleString(), sub: "rows", colorIdx: 0 },
        { label: "Columns", value: String(columns.all.length), sub: "fields", colorIdx: 1 },
        { label: "Numeric", value: String(columns.num.length), sub: "metrics", colorIdx: 2 },
        { label: "Categorical", value: String(columns.cat.length), sub: "dimensions", colorIdx: 3 },
      ]
  }
}

// ---------- AI Executive Summary ----------

export async function fetchAiExecutiveSummary(
  data: DataRow[],
  columns: ColumnInfo,
  fileName: string,
  apiKey: string
): Promise<string> {
  // Build a compact dataset description
  const ncStats = columns.num.slice(0, 6).map((c) => ({
    col: c,
    sum: sumCol(data, c),
    avg: avgCol(data, c),
    min: minCol(data, c),
    max: maxCol(data, c),
    std: stdCol(data, c),
  }))
  const catTops = columns.cat.slice(0, 4).map((c) => {
    const grouped = groupBy(data, c)
    const top = Object.entries(grouped)
      .map(([k, rs]) => ({ k, n: rs.length }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 5)
    return { col: c, top }
  })

  const prompt = `===DATASET===
File: ${fileName}
Total rows: ${data.length}
Columns (${columns.all.length}): numeric=[${columns.num.join(", ")}], categorical=[${columns.cat.join(
    ", "
  )}], date=[${columns.dt.join(", ")}]

Numeric stats:
${ncStats
  .map(
    (s) =>
      `- ${s.col}: sum=${fmtNum(s.sum)}, avg=${fmtNum(s.avg)}, min=${fmtNum(s.min)}, max=${fmtNum(
        s.max
      )}, std=${fmtNum(s.std)}`
  )
  .join("\n")}

Top categories:
${catTops
  .map((t) => `- ${t.col}: ${t.top.map((x) => `${x.k} (${x.n})`).join(", ")}`)
  .join("\n")}

===TASK===
Write a sharp 6–8 sentence Executive Summary suitable for the cover of an analyst report. Cover:
1) what the dataset is about,
2) the most striking numeric finding (with exact numbers),
3) the dominant category,
4) any notable spread / variability,
5) one clear recommendation.
No markdown headers, no bullets — just clean prose paragraphs.`

  const res = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, apiKey }),
  })
  const json = await res.json()
  if (!res.ok) throw new Error(json?.error || `AI request failed (${res.status})`)
  return String(json.text || "").trim()
}

// ---------- PDF builder helpers ----------

const PAGE_W = 297 // mm - A4 landscape
const PAGE_H = 210
const MARGIN = 14

const setFill = (pdf: jsPDF, c: [number, number, number]) => pdf.setFillColor(c[0], c[1], c[2])
const setStroke = (pdf: jsPDF, c: [number, number, number]) => pdf.setDrawColor(c[0], c[1], c[2])
const setText = (pdf: jsPDF, c: [number, number, number]) => pdf.setTextColor(c[0], c[1], c[2])

function paintBg(pdf: jsPDF, theme: PdfTheme) {
  setFill(pdf, theme.bg)
  pdf.rect(0, 0, PAGE_W, PAGE_H, "F")
}

function drawFooter(pdf: jsPDF, theme: PdfTheme, fileName: string, pageNum: number, totalPages: number) {
  setText(pdf, theme.textDim)
  pdf.setFont("helvetica", "normal")
  pdf.setFontSize(8)
  pdf.text(`DataViz Studio  ·  ${fileName}`, MARGIN, PAGE_H - 6)
  pdf.text(`Page ${pageNum} of ${totalPages}`, PAGE_W - MARGIN, PAGE_H - 6, { align: "right" })

  // thin top border line for footer
  setStroke(pdf, theme.surface2)
  pdf.setLineWidth(0.2)
  pdf.line(MARGIN, PAGE_H - 10, PAGE_W - MARGIN, PAGE_H - 10)
}

function drawHeader(pdf: jsPDF, theme: PdfTheme, eyebrow: string, title: string) {
  // logo block
  setFill(pdf, theme.accent)
  pdf.roundedRect(MARGIN, MARGIN, 5.5, 5.5, 1.2, 1.2, "F")

  setText(pdf, theme.textDim)
  pdf.setFont("helvetica", "normal")
  pdf.setFontSize(8)
  pdf.text("DATAVIZ STUDIO", MARGIN + 8, MARGIN + 4)

  setText(pdf, theme.textDim)
  pdf.setFontSize(8)
  pdf.text(eyebrow.toUpperCase(), PAGE_W - MARGIN, MARGIN + 4, { align: "right" })

  // title
  setText(pdf, theme.text)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(20)
  pdf.text(title, MARGIN, MARGIN + 16)

  // accent underline
  setFill(pdf, theme.accent)
  pdf.rect(MARGIN, MARGIN + 19, 24, 0.8, "F")
}

function drawKpiBoxes(pdf: jsPDF, theme: PdfTheme, kpis: ReportKpi[], y: number) {
  const gap = 4
  const totalGaps = gap * (kpis.length - 1)
  const w = (PAGE_W - MARGIN * 2 - totalGaps) / kpis.length
  const h = 26

  kpis.forEach((kpi, i) => {
    const x = MARGIN + i * (w + gap)
    const palette = theme.kpiPalette[kpi.colorIdx % theme.kpiPalette.length]

    // card body
    setFill(pdf, theme.surface)
    pdf.roundedRect(x, y, w, h, 2.5, 2.5, "F")

    // top color stripe
    setFill(pdf, palette)
    pdf.rect(x, y, w, 0.8, "F")

    // label (top)
    setText(pdf, theme.textDim)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(7)
    const labelText = kpi.label.length > 28 ? kpi.label.slice(0, 26) + "…" : kpi.label
    pdf.text(labelText.toUpperCase(), x + 3.5, y + 5.2)

    // value
    setText(pdf, palette)
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(16)
    const valueText = String(kpi.value)
    const truncatedValue = valueText.length > 18 ? valueText.slice(0, 17) + "…" : valueText
    pdf.text(truncatedValue, x + 3.5, y + 14)

    // sub
    setText(pdf, theme.textMuted)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(7)
    const subText = kpi.sub.length > 32 ? kpi.sub.slice(0, 30) + "…" : kpi.sub
    pdf.text(subText, x + 3.5, y + 22)
  })
}

function drawChartImage(
  pdf: jsPDF,
  theme: PdfTheme,
  imgData: string,
  imgW: number,
  imgH: number,
  y: number
) {
  const maxW = PAGE_W - MARGIN * 2
  const maxH = PAGE_H - y - 14 // leave room for footer
  const ratio = imgW / imgH
  let w = maxW
  let h = w / ratio
  if (h > maxH) {
    h = maxH
    w = h * ratio
  }
  const x = (PAGE_W - w) / 2

  // subtle background frame
  setFill(pdf, theme.surface)
  pdf.roundedRect(x - 1.5, y - 1.5, w + 3, h + 3, 2, 2, "F")

  pdf.addImage(imgData, "PNG", x, y, w, h, undefined, "FAST")
}

// ---------- Cover page ----------

function drawCover(
  pdf: jsPDF,
  theme: PdfTheme,
  opts: {
    fileName: string
    rowCount: number
    totalRows: number
    columnCount: number
    filters: FilterState
  }
) {
  paintBg(pdf, theme)

  // Big logo + brand
  setFill(pdf, theme.accent)
  pdf.roundedRect(MARGIN, MARGIN, 14, 14, 3, 3, "F")

  setText(pdf, theme.text)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(13)
  pdf.text("DATAVIZ", MARGIN + 19, MARGIN + 8.5)

  setText(pdf, theme.textDim)
  pdf.setFont("helvetica", "normal")
  pdf.setFontSize(8.5)
  pdf.text("STUDIO  ·  ANALYST REPORT", MARGIN + 19, MARGIN + 13)

  // Eyebrow
  setText(pdf, theme.accentSoft)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(9)
  pdf.text("BRANDED DATA REPORT", MARGIN, 70)

  // Title (filename)
  setText(pdf, theme.text)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(40)
  const cleanFile = opts.fileName.replace(/\.[^.]+$/, "")
  const titleLines = pdf.splitTextToSize(cleanFile, PAGE_W - MARGIN * 2)
  pdf.text(titleLines.slice(0, 2), MARGIN, 88)

  // Accent bar
  setFill(pdf, theme.accent)
  pdf.rect(MARGIN, 110, 60, 1.2, "F")

  // Stats grid
  const gridY = 122
  const cellW = (PAGE_W - MARGIN * 2) / 4
  const stats: { label: string; value: string }[] = [
    { label: "ROWS ANALYSED", value: opts.rowCount.toLocaleString() },
    { label: "TOTAL ROWS", value: opts.totalRows.toLocaleString() },
    { label: "COLUMNS", value: String(opts.columnCount) },
    { label: "GENERATED", value: new Date().toISOString().slice(0, 10) },
  ]
  stats.forEach((s, i) => {
    const x = MARGIN + i * cellW
    setText(pdf, theme.textDim)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(7.5)
    pdf.text(s.label, x, gridY)

    setText(pdf, theme.text)
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(20)
    pdf.text(s.value, x, gridY + 11)
  })

  // Applied filters
  setText(pdf, theme.textDim)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(8)
  pdf.text("APPLIED FILTERS", MARGIN, 158)

  const filterEntries = Object.entries(opts.filters).filter(([, v]) => v && v !== "__all__")
  if (filterEntries.length === 0) {
    setText(pdf, theme.textMuted)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(10)
    pdf.text("No filters applied · full dataset included", MARGIN, 166)
  } else {
    let cx = MARGIN
    let cy = 166
    filterEntries.forEach(([col, val]) => {
      const text = `${col}: ${val}`
      pdf.setFont("helvetica", "normal")
      pdf.setFontSize(9)
      const tw = pdf.getTextWidth(text) + 6
      if (cx + tw > PAGE_W - MARGIN) {
        cx = MARGIN
        cy += 9
      }
      // pill bg
      setFill(pdf, theme.surface2)
      pdf.roundedRect(cx, cy - 5, tw, 7, 1.8, 1.8, "F")
      setText(pdf, theme.textMuted)
      pdf.text(text, cx + 3, cy)
      cx += tw + 3
    })
  }

  // Bottom branding bar
  setFill(pdf, theme.accent)
  pdf.rect(0, PAGE_H - 4, PAGE_W, 4, "F")
}

// ---------- TOC page ----------

interface TocEntry {
  label: string
  page: number
}

function drawToc(pdf: jsPDF, theme: PdfTheme, entries: TocEntry[]) {
  paintBg(pdf, theme)
  drawHeader(pdf, theme, "Section 01", "Table of Contents")

  let y = MARGIN + 30
  setText(pdf, theme.text)

  entries.forEach((e, idx) => {
    const num = String(idx + 1).padStart(2, "0")

    // index number
    setText(pdf, theme.textDim)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(9)
    pdf.text(num, MARGIN, y)

    // label
    setText(pdf, theme.text)
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(12)
    pdf.text(e.label, MARGIN + 12, y)

    // dotted leader
    const labelW = pdf.getTextWidth(e.label)
    const dotsStart = MARGIN + 14 + labelW
    const dotsEnd = PAGE_W - MARGIN - 14
    setText(pdf, theme.textDim)
    pdf.setFont("helvetica", "normal")
    pdf.setFontSize(9)
    let dx = dotsStart
    let dotStr = ""
    while (dx < dotsEnd) {
      dotStr += "."
      dx += pdf.getTextWidth(".")
    }
    pdf.text(dotStr, dotsStart, y - 0.5)

    // page number
    setText(pdf, theme.text)
    pdf.setFont("helvetica", "bold")
    pdf.setFontSize(11)
    pdf.text(String(e.page), PAGE_W - MARGIN, y, { align: "right" })

    y += 11
    if (y > PAGE_H - 30) return
  })
}

// ---------- AI Executive Summary page ----------

function drawAiSummary(pdf: jsPDF, theme: PdfTheme, summary: string) {
  paintBg(pdf, theme)
  drawHeader(pdf, theme, "Section 02", "AI Executive Summary")

  // Sub-eyebrow
  setText(pdf, theme.accentSoft)
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(8)
  pdf.text("GENERATED BY GEMINI", MARGIN, MARGIN + 26)

  // body
  setText(pdf, theme.text)
  pdf.setFont("helvetica", "normal")
  pdf.setFontSize(11.5)

  const cleaned = summary
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .trim()

  const text = cleaned || "AI summary unavailable for this report."
  const lines = pdf.splitTextToSize(text, PAGE_W - MARGIN * 2 - 20) as string[]

  // text frame
  setFill(pdf, theme.surface)
  const frameH = Math.min(lines.length * 6.5 + 14, PAGE_H - MARGIN - 60)
  pdf.roundedRect(MARGIN, MARGIN + 32, PAGE_W - MARGIN * 2, frameH, 3, 3, "F")

  setText(pdf, theme.text)
  let ty = MARGIN + 42
  for (const line of lines) {
    if (ty > MARGIN + 32 + frameH - 6) break
    pdf.text(line, MARGIN + 8, ty)
    ty += 6.5
  }
}

// ---------- Dashboard tab page ----------

function drawTabPage(
  pdf: jsPDF,
  theme: PdfTheme,
  sectionNum: string,
  tabLabel: string,
  kpis: ReportKpi[],
  imgData: string,
  imgW: number,
  imgH: number
) {
  paintBg(pdf, theme)
  drawHeader(pdf, theme, sectionNum, `${tabLabel} Dashboard`)

  drawKpiBoxes(pdf, theme, kpis, MARGIN + 26)
  drawChartImage(pdf, theme, imgData, imgW, imgH, MARGIN + 60)
}

// ---------- Public types ----------

export interface CapturedTab {
  tab: DashboardTab
  label: string
  kpis: ReportKpi[]
  imgData: string
  imgW: number
  imgH: number
}

export interface BuildReportInput {
  fileName: string
  rowCount: number
  totalRows: number
  columnCount: number
  filters: FilterState
  isLight: boolean
  aiSummary: string | null
  tabs: CapturedTab[]
}

// ---------- Main entry ----------

export function buildBrandedReport(input: BuildReportInput): jsPDF {
  const theme = getPdfTheme(input.isLight)
  const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })

  // Compute pages: cover(1) + TOC(2) + AI(3) + tabs (one each)
  const tocStartPage = 2
  const aiPage = 3
  const firstDashPage = 4

  const tocEntries: TocEntry[] = [
    { label: "Cover", page: 1 },
    { label: "Table of Contents", page: tocStartPage },
    { label: "AI Executive Summary", page: aiPage },
    ...input.tabs.map((t, i) => ({ label: `${t.label} Dashboard`, page: firstDashPage + i })),
  ]

  const totalPages = firstDashPage + input.tabs.length - 1

  // Page 1: Cover
  drawCover(pdf, theme, {
    fileName: input.fileName,
    rowCount: input.rowCount,
    totalRows: input.totalRows,
    columnCount: input.columnCount,
    filters: input.filters,
  })
  // (no footer on cover for clean look)

  // Page 2: TOC
  pdf.addPage()
  drawToc(pdf, theme, tocEntries)
  drawFooter(pdf, theme, input.fileName, 2, totalPages)

  // Page 3: AI Summary
  pdf.addPage()
  drawAiSummary(pdf, theme, input.aiSummary || "AI summary unavailable. Configure GEMINI_API_KEY to enable AI-generated executive summaries.")
  drawFooter(pdf, theme, input.fileName, 3, totalPages)

  // Pages 4..N: Dashboard tabs
  input.tabs.forEach((tab, i) => {
    pdf.addPage()
    const sectionNum = `Section ${String(i + 3).padStart(2, "0")}`
    drawTabPage(pdf, theme, sectionNum, tab.label, tab.kpis, tab.imgData, tab.imgW, tab.imgH)
    drawFooter(pdf, theme, input.fileName, firstDashPage + i, totalPages)
  })

  return pdf
}

// ---------- Tab list helper ----------

export const REPORT_TABS: { id: DashboardTab; label: string }[] = DASHBOARD_TABS.map((t) => ({
  id: t.id,
  label: t.label,
}))
