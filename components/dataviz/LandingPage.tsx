'use client'

import { useCallback, useState, useRef, useEffect, DragEvent } from 'react'
import { useDataViz } from '@/lib/dataviz-store'
import { useSheetPolling, extractSheetId } from '@/lib/sheets-connector'
import { buildSampleFile } from '@/lib/sample-data'
import {
  ArrowRight,
  Upload,
  Sigma,
  LayoutGrid,
  TrendingUp,
  Layers,
  Activity,
  Grid3x3,
  Trophy,
  Compass,
  FileSpreadsheet,
  FileJson,
  FileText,
  Zap,
  Sparkles,
  Database,
  ChartBar,
  PlayCircle,
  Quote,
  Link2,
  Menu,
  X,
} from 'lucide-react'

/* ─────────────── Reveal-on-scroll hook ─────────────── */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.reveal')
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in')
            io.unobserve(e.target)
          }
        })
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' },
    )
    els.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [])
}

/* ─────────────── Feature data ─────────────── */
const features = [
  { icon: Sigma,      name: 'Totals Summary',      desc: 'Grand totals, averages, min/max & counts in one glance.',                  span: 'sm:col-span-2', accent: 'bg-[#002fa7] text-white',  visual: 'bars'    },
  { icon: LayoutGrid, name: 'Executive Overview',  desc: 'KPIs, donuts, breakdowns. Click any slice to cross-filter.',                span: '',              accent: 'bg-[#d1ff36] text-[#111]', visual: 'donut'   },
  { icon: TrendingUp, name: 'Trends + Forecast',   desc: 'Linear regression + exponential smoothing forecast.',                       span: '',              accent: 'bg-white text-[#111]',     visual: 'line'    },
  { icon: Layers,     name: 'Segments',            desc: 'Compare cohorts side-by-side, multi-metric leaderboards.',                  span: 'sm:col-span-2', accent: 'bg-[#ff5c39] text-white',  visual: 'cohort'  },
  { icon: Activity,   name: 'Statistics',          desc: 'IQR, std-dev, outlier detection with live exclusion toggle.',               span: '',              accent: 'bg-white text-[#111]',     visual: 'bell'    },
  { icon: Grid3x3,    name: 'Correlations',        desc: 'Pearson heatmap across every numeric column. Live scatter.',                span: '',              accent: 'bg-[#d1ff36] text-[#111]', visual: 'heatmap' },
  { icon: Trophy,     name: 'Rankings',            desc: 'Pareto, bubble & radar profiles for your top performers.',                  span: '',              accent: 'bg-[#002fa7] text-white',  visual: 'pareto'  },
  { icon: Compass,    name: 'Explorer',            desc: 'Drill into any column. Build your own pivots in seconds.',                  span: '',              accent: 'bg-white text-[#111]',     visual: 'pivot'   },
]

const stats = [
  { num: '8', label: 'Live dashboards' },
  { num: '3', label: 'File formats' },
  { num: '0', label: 'Setup steps' },
  { num: '∞', label: 'Re-runs free' },
]

const formats = [
  { ext: '.CSV',  icon: FileText },
  { ext: '.XLSX', icon: FileSpreadsheet },
  { ext: '.JSON', icon: FileJson },
]

const logos = ['NORTHWIND', 'KEYSTONE', 'AURORA', 'PARALLEL', 'ZENITH', 'OBSIDIAN', 'HELIX', 'LATTICE']

/* ─────────────── Mini visualisations ─────────────── */
function MiniBars() {
  const heights = [55, 80, 35, 95, 65, 45, 85, 60]
  return (
    <div className="flex items-end gap-1 sm:gap-1.5 h-16 sm:h-20 w-full">
      {heights.map((h, i) => (
        <div key={i} className="flex-1 bg-[#111] animate-bar-grow" style={{ height: `${h}%`, animationDelay: `${i * 60}ms` }} />
      ))}
    </div>
  )
}
function MiniDonut() {
  return (
    <svg viewBox="0 0 100 100" className="w-16 h-16 sm:w-20 sm:h-20 -rotate-90">
      <circle cx="50" cy="50" r="38" fill="none" stroke="#11111122" strokeWidth="14" />
      <circle cx="50" cy="50" r="38" fill="none" stroke="#111"     strokeWidth="14" strokeDasharray="170 240" />
      <circle cx="50" cy="50" r="38" fill="none" stroke="#002fa7"  strokeWidth="14" strokeDasharray="60 240"  strokeDashoffset="-170" />
    </svg>
  )
}
function MiniLine() {
  return (
    <svg viewBox="0 0 200 80" className="w-full h-16 sm:h-20">
      <polyline fill="none" stroke="#111" strokeWidth="2.5" points="0,60 25,52 50,55 75,38 100,42 125,28 150,22 175,18 200,12" className="animate-draw-line" />
      <polyline fill="none" stroke="#002fa7" strokeWidth="2" strokeDasharray="4 4" points="200,12 215,8" />
      {[0, 25, 50, 75, 100, 125, 150, 175, 200].map((x, i) => {
        const y = [60, 52, 55, 38, 42, 28, 22, 18, 12][i]
        return <circle key={i} cx={x} cy={y} r="2.5" fill="#111" />
      })}
    </svg>
  )
}
function MiniCohort() {
  return (
    <div className="grid grid-cols-6 gap-1 w-full">
      {Array.from({ length: 24 }).map((_, i) => {
        const intensity = Math.round(Math.abs(Math.sin(i * 1.7)) * 100) / 100
        return <div key={i} className="aspect-square" style={{ background: `rgba(255,255,255,${0.15 + intensity * 0.85})` }} />
      })}
    </div>
  )
}
function MiniBell() {
  return (
    <svg viewBox="0 0 200 80" className="w-full h-16 sm:h-20">
      <path d="M 0 75 Q 50 75, 75 40 T 150 75 T 200 75" fill="#11111118" stroke="#111" strokeWidth="2" />
      <line x1="100" y1="20" x2="100" y2="78" stroke="#002fa7" strokeWidth="1.5" strokeDasharray="3 3" />
    </svg>
  )
}
function MiniHeatmap() {
  return (
    <div className="grid grid-cols-5 gap-0.5">
      {Array.from({ length: 25 }).map((_, i) => {
        const v = Math.round(Math.abs(Math.sin(i * 0.7) * Math.cos(i * 0.3)) * 100) / 100
        return <div key={i} className="aspect-square" style={{ background: v > 0.5 ? `rgba(0,47,167,${v})` : `rgba(17,17,17,${Math.round(v * 60) / 100})` }} />
      })}
    </div>
  )
}
function MiniPareto() {
  const heights = [90, 75, 60, 45, 35, 25, 18, 12]
  return (
    <div className="relative h-16 sm:h-20 w-full">
      <div className="flex items-end gap-1 h-full">
        {heights.map((h, i) => <div key={i} className="flex-1 bg-white/70 animate-bar-grow" style={{ height: `${h}%`, animationDelay: `${i * 50}ms` }} />)}
      </div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        <polyline fill="none" stroke="#d1ff36" strokeWidth="2.5" points="6,90 18,72 30,55 42,40 54,30 66,22 78,16 90,10" />
      </svg>
    </div>
  )
}
function MiniPivot() {
  const vals = [42, 8, 73, 19, 56, 34, 87, 12, 65, 28, 91, 47, 16, 78, 53, 39]
  return (
    <div className="grid grid-cols-4 gap-px bg-[#111] border-2 border-[#111]">
      {vals.map((v, i) => (
        <div key={i} className={`aspect-square text-[8px] font-mono flex items-center justify-center ${i % 5 === 0 ? 'bg-[#d1ff36]' : 'bg-white'}`}>{v}</div>
      ))}
    </div>
  )
}
function MiniVisual({ kind }: { kind: string }) {
  switch (kind) {
    case 'bars':    return <MiniBars />
    case 'donut':   return <MiniDonut />
    case 'line':    return <MiniLine />
    case 'cohort':  return <MiniCohort />
    case 'bell':    return <MiniBell />
    case 'heatmap': return <MiniHeatmap />
    case 'pareto':  return <MiniPareto />
    case 'pivot':   return <MiniPivot />
    default: return null
  }
}

/* ─────────────── Live demo ─────────────── */
function LiveDemo() {
  return (
    <div className="surface-card-strong bg-white p-3 sm:p-5 md:p-6 overflow-hidden">
      <div className="flex items-center justify-between border-b-2 border-[#111] pb-2.5 sm:pb-3 mb-3 sm:mb-4">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-[#ff5c39] border border-[#111]" />
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-[#d1ff36] border border-[#111]" />
          <span className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-[#002fa7] border border-[#111]" />
        </div>
        <span className="font-mono text-[9px] sm:text-[10px] tracking-[0.14em] sm:tracking-[0.18em] uppercase truncate px-2">dataviz/sales_q4.csv</span>
        <span className="font-mono text-[9px] sm:text-[10px] hidden sm:inline">12,481 rows</span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 mb-3 sm:mb-4">
        {[
          { label: 'Revenue',    v: '$2.41M', d: '+18.4%', good: true  },
          { label: 'Orders',     v: '12,481', d: '+9.7%',  good: true  },
          { label: 'Avg ticket', v: '$193',   d: '-2.1%',  good: false },
          { label: 'Conversion', v: '4.86%',  d: '+0.6pp', good: true  },
        ].map((k) => (
          <div key={k.label} className="border-2 border-[#111] p-2 sm:p-3">
            <div className="font-mono text-[8px] sm:text-[9px] uppercase tracking-widest text-[#52525b] truncate">{k.label}</div>
            <div className="font-display text-base sm:text-xl md:text-2xl font-extrabold mt-0.5 sm:mt-1">{k.v}</div>
            <div className={`font-mono text-[9px] sm:text-[10px] mt-0.5 sm:mt-1 ${k.good ? 'text-[#002fa7]' : 'text-[#ff5c39]'}`}>{k.d}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 sm:gap-3">
        <div className="md:col-span-2 border-2 border-[#111] p-2.5 sm:p-3">
          <div className="flex items-center justify-between mb-2 gap-2">
            <div className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest truncate">Revenue trend</div>
            <div className="flex gap-2 sm:gap-3 font-mono text-[9px] sm:text-[10px] flex-shrink-0">
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-[#111]" /> Actual</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 bg-[#002fa7]" /> Forecast</span>
            </div>
          </div>
          <svg viewBox="0 0 400 130" className="w-full h-24 sm:h-32">
            {[26, 52, 78, 104].map((y) => <line key={y} x1="0" y1={y} x2="400" y2={y} stroke="#11111118" strokeWidth="1" />)}
            <path d="M 0,100 L 30,85 L 60,90 L 90,72 L 120,78 L 150,55 L 180,60 L 210,40 L 240,48 L 270,30 L 300,38 L 330,25 L 360,18 L 400,12 L 400,130 L 0,130 Z" fill="#11111110" />
            <polyline fill="none" stroke="#111" strokeWidth="2.5" points="0,100 30,85 60,90 90,72 120,78 150,55 180,60 210,40 240,48 270,30 300,38 330,25" className="animate-draw-line" />
            <polyline fill="none" stroke="#002fa7" strokeWidth="2.5" strokeDasharray="5 4" points="330,25 360,18 400,12" />
            {[[0,100],[30,85],[60,90],[90,72],[120,78],[150,55],[180,60],[210,40],[240,48],[270,30],[300,38],[330,25]].map(([x,y], i) => (
              <circle key={i} cx={x} cy={y} r="2.5" fill="#111" />
            ))}
          </svg>
        </div>

        <div className="border-2 border-[#111] p-2.5 sm:p-3 flex flex-col">
          <div className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest mb-2">Mix by category</div>
          <div className="flex-1 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-24 h-24 sm:w-28 sm:h-28 -rotate-90">
              <circle cx="50" cy="50" r="38" fill="none" stroke="#11111118" strokeWidth="16" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="#111"     strokeWidth="16" strokeDasharray="110 240" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="#002fa7"  strokeWidth="16" strokeDasharray="70 240"  strokeDashoffset="-110" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="#d1ff36"  strokeWidth="16" strokeDasharray="40 240"  strokeDashoffset="-180" />
              <circle cx="50" cy="50" r="38" fill="none" stroke="#ff5c39"  strokeWidth="16" strokeDasharray="20 240"  strokeDashoffset="-220" />
            </svg>
          </div>
          <div className="grid grid-cols-2 gap-1 font-mono text-[8px] sm:text-[9px] mt-2">
            {[['#111','Direct','46%'],['#002fa7','Search','29%'],['#d1ff36','Social','17%'],['#ff5c39','Other','8%']].map(([c,l,v]) => (
              <div key={l} className="flex items-center gap-1.5">
                <span className="w-2 h-2 flex-shrink-0" style={{ background: c as string }} />
                <span className="flex-1 truncate">{l}</span>
                <span className="font-bold">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 mt-2 sm:mt-3">
        {[
          { l: 'Top region',    v: 'EU-West'    },
          { l: 'Best segment',  v: 'Enterprise' },
          { l: 'Outliers',      v: '7 found'    },
          { l: 'Forecast acc.', v: '94.2%'      },
        ].map((b) => (
          <div key={b.l} className="border-2 border-[#111] p-2">
            <div className="font-mono text-[8px] sm:text-[9px] uppercase text-[#52525b] truncate">{b.l}</div>
            <div className="font-display text-sm sm:text-base font-extrabold truncate">{b.v}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ─────────────── Sheet connect card ─────────────── */
const INTERVAL_OPTIONS: { label: string; ms: number }[] = [
  { label: '30s', ms: 30_000 },
  { label: '1m',  ms: 60_000 },
  { label: '5m',  ms: 300_000 },
]

function SheetConnectCard() {
  const [url, setUrl] = useState('')
  const [intervalMs, setIntervalMs] = useState(60_000)
  const [activeUrl, setActiveUrl] = useState('')
  const [activeInterval, setActiveInterval] = useState(0)
  const [validationError, setValidationError] = useState<string | null>(null)
  const { status, lastSyncedAt } = useSheetPolling(activeUrl, activeInterval)

  const handleConnect = () => {
    setValidationError(null)
    const trimmed = url.trim()
    if (!extractSheetId(trimmed)) {
      setValidationError('That does not look like a Google Sheets URL.')
      return
    }
    setActiveUrl(trimmed)
    setActiveInterval(intervalMs)
  }

  const isConnected = activeUrl.length > 0

  return (
    <div data-testid="sheet-connect-card" className="mt-4 border-2 border-[#111] bg-white p-3.5 sm:p-5">
      <div className="flex items-center gap-2 mb-3 flex-wrap">
        <span className="tag-mono tag-yellow">Step · 01b</span>
        <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest text-[#52525b]">or pull from Google Sheets</span>
      </div>

      <div className="flex flex-col gap-2">
        <div className="relative">
          <Link2 className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#52525b] pointer-events-none" />
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste Google Sheets URL"
            data-testid="sheet-url-input"
            className="w-full h-[44px] pl-9 pr-3 border-2 border-[#111] bg-white font-mono text-[12px] text-[#111] placeholder:text-[#52525b]/70 focus:outline-none focus:-translate-x-[2px] focus:-translate-y-[2px] focus:shadow-brutal transition-[transform,box-shadow]"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div role="radiogroup" aria-label="Refresh interval" data-testid="sheet-interval-group" className="inline-flex border-2 border-[#111] bg-white h-[44px] flex-1 sm:flex-initial">
            {INTERVAL_OPTIONS.map((opt, i) => {
              const selected = intervalMs === opt.ms
              return (
                <button
                  key={opt.ms}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setIntervalMs(opt.ms)}
                  data-testid={`sheet-interval-${opt.label}`}
                  className={`flex-1 sm:flex-initial px-3 sm:px-4 font-mono text-[11px] uppercase tracking-[0.1em] font-bold transition-colors ${i > 0 ? 'border-l-2 border-[#111]' : ''} ${selected ? 'bg-[#002fa7] text-white' : 'bg-white text-[#111] hover:bg-[#f4f4f0]'}`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
          <button type="button" onClick={handleConnect} data-testid="sheet-connect-btn" className="btn-brutal btn-brutal-blue h-[44px] px-5 whitespace-nowrap flex-1 sm:flex-initial">
            {isConnected ? 'Reconnect' : 'Connect'} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p className="mt-3 font-mono text-[9px] sm:text-[11px] uppercase tracking-[0.06em] text-[#52525b] leading-relaxed" data-testid="sheet-helper-text">
        Open your Sheet → File → Share → Anyone with link can view → copy URL
      </p>

      {validationError && (
        <div className="mt-3 border-2 border-[#ff5c39] bg-[#fff1ed] text-[#7a2812] p-2.5 font-mono text-xs" data-testid="sheet-validation-error">⚠ {validationError}</div>
      )}
      {isConnected && status === 'live' && (
        <div className="mt-3 inline-flex items-center gap-2 font-mono text-[10px] sm:text-[11px] text-[#111] flex-wrap" data-testid="sheet-status-live">
          <span className="w-2 h-2 rounded-full bg-[#16a34a] animate-pulse" />
          Live · syncing every {INTERVAL_OPTIONS.find((o) => o.ms === activeInterval)?.label}
          {lastSyncedAt && <span className="text-[#52525b]">· last sync {lastSyncedAt.toLocaleTimeString()}</span>}
        </div>
      )}
      {isConnected && status === 'error' && (
        <div className="mt-3 border-2 border-[#ff5c39] bg-[#fff1ed] text-[#7a2812] p-2.5 font-mono text-xs" data-testid="sheet-status-error">⚠ Sheet not accessible. Set it to Anyone with link can view in Google Sheets and try again.</div>
      )}
    </div>
  )
}

/* ─────────────── Landing page ─────────────── */
export function LandingPage() {
  useReveal()
  const { loadFile } = useDataViz()
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Lock body scroll when mobile menu open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => { document.body.style.overflow = '' }
  }, [mobileMenuOpen])

  const handleFile = useCallback(async (file: File) => {
    setError(null)
    try { await loadFile(file) }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to load file') }
  }, [loadFile])

  const handleSample = useCallback(async () => {
    setError(null)
    try {
      const file = buildSampleFile()
      await loadFile(file)
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to load sample data') }
  }, [loadFile])

  const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file)
  }, [handleFile])
  const handleDragOver = useCallback((e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setIsDragging(true) }, [])
  const handleDragLeave = useCallback(() => setIsDragging(false), [])
  const onPick = () => fileInputRef.current?.click()
  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (f) handleFile(f)
  }
  const scrollTo = (id: string) => {
    setMobileMenuOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden hero-gradient pb-[68px] sm:pb-0">
      {/* ── Bold colorful gradient mesh background — same as Dashboard ── */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -top-40 -left-32 w-[420px] h-[420px] sm:w-[520px] sm:h-[520px] rounded-full opacity-[0.18] blur-[90px] animate-blob-drift" style={{ background: 'radial-gradient(circle, #002fa7 0%, transparent 70%)' }} />
        <div className="absolute top-40 right-[-120px] w-[380px] h-[380px] sm:w-[480px] sm:h-[480px] rounded-full opacity-[0.22] blur-[90px] animate-blob-drift" style={{ background: 'radial-gradient(circle, #d1ff36 0%, transparent 70%)', animationDelay: '3s' }} />
        <div className="absolute bottom-[-140px] left-1/3 w-[440px] h-[440px] sm:w-[560px] sm:h-[560px] rounded-full opacity-[0.18] blur-[100px] animate-blob-drift" style={{ background: 'radial-gradient(circle, #ff5c39 0%, transparent 70%)', animationDelay: '6s' }} />
        <div className="absolute top-1/2 left-[55%] w-[320px] h-[320px] sm:w-[380px] sm:h-[380px] rounded-full opacity-[0.14] blur-[80px] animate-blob-drift" style={{ background: 'radial-gradient(circle, #6e3ff7 0%, transparent 70%)', animationDelay: '9s' }} />
        <div className="absolute inset-0 dot-bg opacity-[0.30]" />
      </div>

      {/* ─────────── NAV (matches Dashboard topbar look) ─────────── */}
      <nav
        className={`sticky top-0 z-50 transition-all ${scrolled ? 'bg-[var(--background)]/92 backdrop-blur-[14px] border-b-2 border-[var(--foreground)]' : 'bg-transparent border-b-2 border-transparent'}`}
        data-testid="landing-nav"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[56px] sm:h-[60px] flex items-center justify-between gap-3">
          {/* Brand — same chunky tile as Dashboard */}
          <div className="flex items-center gap-[10px] flex-shrink-0">
            <div
              className="w-[34px] h-[34px] sm:w-[36px] sm:h-[36px] border-2 border-[var(--foreground)] flex items-center justify-center font-display text-[15px] font-extrabold text-white"
              style={{ background: 'linear-gradient(135deg, #002fa7 0%, #6e3ff7 100%)', boxShadow: '3px 3px 0 0 var(--foreground)' }}
            >
              D
            </div>
            <div className="flex flex-col leading-none">
              <span className="font-display text-[12px] sm:text-[13px] font-extrabold tracking-[0.1em] uppercase text-[var(--foreground)]">DataViz</span>
              <span className="font-mono text-[7px] sm:text-[8px] uppercase tracking-[0.2em] text-[var(--foreground-muted)] mt-[3px]">Studio · v9.0</span>
            </div>
          </div>

          {/* Desktop nav links */}
          <div className="hidden md:flex items-center gap-6 font-mono text-[11px] uppercase tracking-widest">
            <button onClick={() => scrollTo('features')} className="hover:text-[#002fa7] transition-colors" data-testid="nav-features">Features</button>
            <button onClick={() => scrollTo('demo')} className="hover:text-[#002fa7] transition-colors" data-testid="nav-demo">Demo</button>
            <button onClick={() => scrollTo('how')} className="hover:text-[#002fa7] transition-colors" data-testid="nav-how">How it works</button>
            <button onClick={handleSample} className="hover:text-[#002fa7] transition-colors flex items-center gap-1" data-testid="nav-sample">
              <Sparkles className="w-3 h-3" /> Try sample
            </button>
          </div>

          <div className="flex items-center gap-2">
            {/* Desktop CTA */}
            <button onClick={() => scrollTo('drop-zone')} className="hidden sm:inline-flex btn-brutal btn-brutal-blue !py-2 !px-3 sm:!px-4 text-[11px]" data-testid="nav-cta">
              <Upload className="w-3.5 h-3.5" /> <span>Start</span>
            </button>
            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label="Toggle menu"
              data-testid="mobile-menu-toggle"
              className="md:hidden w-[44px] h-[44px] border-2 border-[var(--foreground)] bg-[var(--surface)] flex items-center justify-center hover:bg-[var(--c2)] transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t-2 border-[var(--foreground)] bg-[var(--background)] animate-drop-in" data-testid="mobile-menu">
            <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col gap-1">
              {[
                { id: 'features', label: 'Features' },
                { id: 'demo',     label: 'Live demo' },
                { id: 'how',      label: 'How it works' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => scrollTo(item.id)}
                  className="text-left font-display font-bold uppercase tracking-[0.08em] text-sm border-2 border-[var(--foreground)] bg-[var(--surface)] px-4 py-3.5 hover:bg-[var(--c2)] transition-colors"
                  data-testid={`mobile-nav-${item.id}`}
                >
                  {item.label}
                </button>
              ))}
              <button
                onClick={() => { setMobileMenuOpen(false); handleSample() }}
                className="text-left font-display font-bold uppercase tracking-[0.08em] text-sm border-2 border-[var(--foreground)] bg-[var(--c2)] px-4 py-3.5 hover:bg-[#bce62b] transition-colors flex items-center gap-2"
                data-testid="mobile-nav-sample"
              >
                <Sparkles className="w-4 h-4" /> Try sample data
              </button>
              <button
                onClick={() => scrollTo('drop-zone')}
                className="text-left font-display font-bold uppercase tracking-[0.08em] text-sm border-2 border-[var(--foreground)] bg-[#002fa7] text-white px-4 py-3.5 hover:bg-[#002277] transition-colors flex items-center gap-2"
                data-testid="mobile-nav-cta"
              >
                <Upload className="w-4 h-4" /> Upload your file
              </button>
            </div>
          </div>
        )}
      </nav>

      {/* ─────────── HERO ─────────── */}
      <section className="relative px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-28">
        <div className="absolute inset-0 grid-bg pointer-events-none opacity-50 sm:opacity-70" />

        <div className="relative max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left: copy */}
          <div className="lg:col-span-7">
            <div className="reveal animate-section-in tag-mono mb-4 sm:mb-7">
              <span className="w-1.5 h-1.5 bg-[#002fa7] rounded-full animate-blink" />
              v9.0 · 8 Dashboards · Forecast
            </div>

            <h1 className="reveal delay-1 font-display font-black tracking-tighter leading-[0.9] text-[clamp(36px,10vw,88px)]">
              Drop your data.<br />
              <span className="inline-block bg-[#d1ff36] px-2 -ml-1 box-decoration-clone">Own the story.</span>
            </h1>

            <p className="reveal delay-2 mt-4 sm:mt-6 text-[15px] sm:text-lg max-w-xl text-[var(--foreground-muted)] leading-relaxed font-medium">
              Upload a CSV, Excel or JSON file and get{' '}
              <span className="text-[#111] font-bold">8 live dashboards</span> — KPIs, forecasts,
              correlations, rankings & a full summary panel. No setup. No SQL.
            </p>

            <div className="reveal delay-3 mt-6 sm:mt-9 flex flex-col sm:flex-row gap-2.5 sm:gap-3">
              <button onClick={onPick} className="btn-brutal btn-brutal-blue h-[48px]" data-testid="hero-upload-btn">
                <Upload className="w-4 h-4" /> Upload your file
              </button>
              <button onClick={handleSample} className="btn-brutal btn-brutal-yellow h-[48px]" data-testid="hero-sample-btn" title="Load a built-in 540-day retail dataset — zero upload required">
                <PlayCircle className="w-4 h-4" /> Try sample data
              </button>
              <button onClick={() => scrollTo('demo')} className="btn-brutal btn-brutal-ghost h-[48px]" data-testid="hero-demo-btn">
                See live demo <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="reveal delay-4 mt-6 sm:mt-8 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] sm:text-[11px] uppercase tracking-widest text-[var(--foreground-muted)]">
              <span className="flex items-center gap-1.5"><Zap className="w-3 h-3 text-[#002fa7] flex-shrink-0" /> 100% client-side</span>
              <span className="flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-[#002fa7] flex-shrink-0" /> AI-assisted</span>
              <span className="flex items-center gap-1.5"><Database className="w-3 h-3 text-[#002fa7] flex-shrink-0" /> Any file shape</span>
              <span className="flex items-center gap-1.5"><PlayCircle className="w-3 h-3 text-[#002fa7] flex-shrink-0" /> No signup</span>
            </div>
          </div>

          {/* Right: dropzone */}
          <div className="lg:col-span-5 reveal delay-2">
            <div
              id="drop-zone"
              onClick={onPick}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              data-testid="hero-dropzone"
              className={`relative border-2 border-dashed bg-white p-5 sm:p-8 cursor-pointer transition-all ${isDragging ? 'border-[#002fa7] -translate-x-1 -translate-y-1 shadow-brutal-blue' : 'border-[#111] hover:-translate-x-1 hover:-translate-y-1 hover:shadow-brutal'}`}
            >
              <div className="flex items-center justify-between mb-4 sm:mb-5">
                <span className="tag-mono tag-yellow">Step · 01</span>
                <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-widest text-[#52525b]">Drag here ↓</span>
              </div>

              <div className="flex flex-col items-center text-center py-2 sm:py-5">
                <div className="relative mb-3 sm:mb-4">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 bg-[#002fa7] flex items-center justify-center animate-pulse-ring">
                    <Upload className="w-6 h-6 sm:w-8 sm:h-8 text-white" strokeWidth={2.5} />
                  </div>
                </div>
                <h3 className="font-display text-lg sm:text-xl font-extrabold">Drop your dataset</h3>
                <p className="text-xs sm:text-sm text-[#52525b] mt-1.5 max-w-xs">We auto-detect columns, types, dates & relationships.</p>

                <button onClick={(e) => { e.stopPropagation(); onPick() }} className="btn-brutal btn-brutal-blue mt-4 sm:mt-5 w-full h-[48px]" data-testid="dropzone-pick-btn">
                  Choose a file <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  onClick={(e) => { e.stopPropagation(); void handleSample() }}
                  className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#002fa7] underline underline-offset-4 hover:text-[#111] flex items-center gap-1.5 py-2 px-1"
                  data-testid="dropzone-sample-btn"
                >
                  <Sparkles className="w-3 h-3" /> or try with sample data
                </button>

                <div className="flex flex-wrap gap-2 justify-center mt-4 sm:mt-5">
                  {formats.map((f) => (
                    <span key={f.ext} className="font-mono text-[10px] tracking-widest uppercase border-2 border-[#111] px-2.5 py-1 flex items-center gap-1 bg-[var(--background)]">
                      <f.icon className="w-3 h-3" /> {f.ext}
                    </span>
                  ))}
                </div>
              </div>

              <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls,.json" onChange={onFileChange} className="hidden" data-testid="file-input" />
            </div>

            {error && (
              <div className="mt-3 border-2 border-[#ff5c39] bg-[#fff1ed] text-[#7a2812] p-3 font-mono text-xs" data-testid="upload-error">⚠ {error}</div>
            )}

            <SheetConnectCard />
          </div>
        </div>
      </section>

      {/* ─────────── STATS STRIPE ─────────── */}
      <section className="border-y-2 border-[#111] bg-[#111] text-[#f4f4f0]" data-testid="stats-strip">
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-4 divide-x-2 divide-[#f4f4f0]/15">
          {stats.map((s, i) => (
            <div key={s.label} className={`text-center py-6 sm:py-9 px-3 ${i >= 2 ? 'border-t-2 md:border-t-0 border-[#f4f4f0]/15' : ''}`}>
              <div className="font-display text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight">{s.num}</div>
              <div className="font-mono text-[9px] sm:text-[11px] uppercase tracking-[0.18em] text-[#d1ff36] mt-1">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ─────────── LOGO TICKER ─────────── */}
      <section className="border-b-2 border-[#111] bg-[var(--background)] py-4 sm:py-5">
        <div className="marquee">
          <div className="marquee-inner animate-ticker-x">
            {[...logos, ...logos].map((l, i) => (
              <div key={i} className="px-6 sm:px-12 font-display font-black text-lg sm:text-2xl tracking-tighter text-[#52525b] whitespace-nowrap">
                {l}<span className="text-[#002fa7]">●</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────── FEATURES (BENTO) ─────────── */}
      <section id="features" className="px-4 sm:px-6 lg:px-8 py-14 sm:py-24 lg:py-28">
        <div className="max-w-7xl mx-auto">
          <div className="reveal max-w-2xl mb-8 sm:mb-14">
            <span className="tag-mono mb-4">02 · Capabilities</span>
            <h2 className="font-display text-[34px] sm:text-5xl lg:text-6xl font-black tracking-tighter leading-[0.95] mt-3 sm:mt-4">
              Eight dashboards.<br />
              <span className="text-[#002fa7]">Zero spreadsheets.</span>
            </h2>
            <p className="mt-3 sm:mt-4 text-[15px] sm:text-lg text-[var(--foreground-muted)] font-medium">
              Every chart, every metric, every cross-filter — pre-built and waiting for your data.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {features.map((f, i) => {
              const Icon = f.icon
              return (
                <div
                  key={f.name}
                  className={`reveal delay-${(i % 6) + 1} surface-card p-4 sm:p-6 ${f.span} flex flex-col`}
                  data-testid={`feature-${f.name.toLowerCase().replace(/\s+/g,'-').replace(/\+/g,'')}`}
                >
                  <div className="flex items-center justify-between mb-3 sm:mb-4">
                    <div className={`w-10 h-10 border-2 border-[#111] flex items-center justify-center ${f.accent}`}>
                      <Icon className="w-5 h-5" strokeWidth={2.4} />
                    </div>
                    <span className="font-mono text-[10px] tracking-widest text-[#52525b]">0{i + 1}</span>
                  </div>

                  <div className="font-display text-lg sm:text-xl font-extrabold mb-1.5">{f.name}</div>
                  <p className="text-sm text-[var(--foreground-muted)] leading-relaxed mb-4 sm:mb-5 flex-1">{f.desc}</p>

                  <div className={`-mx-4 -mb-4 sm:-mx-6 sm:-mb-6 px-4 sm:px-6 py-4 border-t-2 border-[#111] ${f.accent.includes('text-white') ? f.accent : 'bg-[var(--background-2)]'}`}>
                    <MiniVisual kind={f.visual} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ─────────── SOCIAL PROOF ─────────── */}
      <section className="px-4 sm:px-6 lg:px-8 py-12 sm:py-20 border-b-2 border-[#111]" data-testid="testimonials">
        <div className="max-w-7xl mx-auto">
          <div className="reveal max-w-2xl mb-7 sm:mb-12">
            <span className="tag-mono mb-4">•— Said out loud</span>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tighter leading-[0.95] mt-3 sm:mt-4">
              Analysts who stopped<br />
              <span className="bg-[#d1ff36] px-2 box-decoration-clone">building charts by hand.</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {[
              { q: 'Dropped our Q3 export in. Had KPIs, forecast and a Pareto in under ten seconds. Saved me two afternoons.', a: 'Priya R.', r: 'Growth Analyst, D2C',     c: 'bg-white' },
              { q: 'The cross-filter flow is basically Tableau without the license. I keep this tab pinned every Monday.',     a: 'Marc B.',  r: 'Ops Lead, Logistics',     c: 'bg-[#d1ff36]' },
              { q: 'The Hindi/Hinglish chart explanations alone got buy-in from our non-analyst founders. Underrated feature.', a: 'Aditi S.', r: 'Founder, SaaS (India)', c: 'bg-[#002fa7] text-white' },
            ].map((t, i) => (
              <figure key={i} className={`reveal delay-${i + 1} border-2 border-[#111] p-5 sm:p-7 ${t.c} flex flex-col`} data-testid={`testimonial-${i + 1}`} style={{ boxShadow: '4px 4px 0 0 #111' }}>
                <Quote className={`w-6 h-6 mb-3 ${t.c.includes('text-white') ? 'text-white/70' : 'text-[#111]/70'}`} strokeWidth={2.2} />
                <blockquote className="font-display text-base sm:text-lg font-bold leading-snug flex-1">&ldquo;{t.q}&rdquo;</blockquote>
                <figcaption className={`mt-4 sm:mt-5 pt-3 sm:pt-4 border-t-2 ${t.c.includes('text-white') ? 'border-white/30' : 'border-[#111]/25'}`}>
                  <div className="font-display font-extrabold text-sm">{t.a}</div>
                  <div className={`font-mono text-[10px] uppercase tracking-[0.14em] mt-0.5 ${t.c.includes('text-white') ? 'text-white/75' : 'text-[#52525b]'}`}>{t.r}</div>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ─────────── LIVE DEMO ─────────── */}
      <section id="demo" className="px-4 sm:px-6 lg:px-8 py-14 sm:py-24 bg-[var(--background-2)] border-y-2 border-[#111]">
        <div className="max-w-7xl mx-auto">
          <div className="reveal max-w-2xl mb-7 sm:mb-12">
            <span className="tag-mono mb-4">03 · Live preview</span>
            <h2 className="font-display text-[34px] sm:text-5xl lg:text-6xl font-black tracking-tighter leading-[0.95] mt-3 sm:mt-4">
              This is your <span className="bg-[#002fa7] text-white px-2 box-decoration-clone">control room</span>
              <span className="block">— in 3 seconds.</span>
            </h2>
          </div>

          <div className="reveal delay-2"><LiveDemo /></div>

          <div className="reveal delay-3 mt-5 sm:mt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4">
            <div className="font-mono text-[10px] sm:text-[11px] uppercase tracking-widest text-[var(--foreground-muted)]">All charts shown above are generated automatically.</div>
            <button onClick={() => scrollTo('drop-zone')} className="btn-brutal btn-brutal-yellow h-[48px] w-full sm:w-auto" data-testid="demo-cta">
              Try it now <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* ─────────── HOW IT WORKS ─────────── */}
      <section id="how" className="px-4 sm:px-6 lg:px-8 py-14 sm:py-24 lg:py-28">
        <div className="max-w-7xl mx-auto">
          <div className="reveal max-w-2xl mb-8 sm:mb-14">
            <span className="tag-mono mb-4">04 · How it works</span>
            <h2 className="font-display text-[34px] sm:text-5xl lg:text-6xl font-black tracking-tighter leading-[0.95] mt-3 sm:mt-4">Three steps.<br />Maximum signal.</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            {[
              { n: '01', title: 'Drop the file', desc: 'CSV, Excel or JSON. Any shape, any size — even messy exports work.', icon: Upload,    color: 'bg-white' },
              { n: '02', title: 'We analyse',    desc: 'Auto-detect types, dates, outliers and relationships across columns.', icon: ChartBar,  color: 'bg-[#d1ff36]' },
              { n: '03', title: 'You decide',    desc: 'Cross-filter, forecast, build pivots and export PDF reports in clicks.', icon: Sparkles, color: 'bg-[#002fa7] text-white' },
            ].map((s, i) => {
              const Icon = s.icon
              return (
                <div key={s.n} className={`reveal delay-${i + 1} relative border-2 border-[#111] p-5 sm:p-8 ${s.color} flex flex-col min-h-[220px] sm:min-h-[260px]`} data-testid={`step-${s.n}`}>
                  <div className="font-display font-black text-5xl sm:text-7xl tracking-tighter leading-none opacity-90">{s.n}</div>
                  <div className="mt-auto pt-5 sm:pt-6">
                    <Icon className="w-6 h-6 sm:w-7 sm:h-7 mb-2 sm:mb-3" strokeWidth={2.4} />
                    <div className="font-display text-lg sm:text-2xl font-extrabold mb-1.5 sm:mb-2">{s.title}</div>
                    <p className={`text-sm font-medium leading-relaxed ${s.color.includes('text-white') ? 'text-white/85' : 'text-[#52525b]'}`}>{s.desc}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* ─────────── BIG CTA ─────────── */}
      <section className="bg-[#002fa7] text-white border-y-2 border-[#111] py-16 sm:py-28 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        <div className="absolute inset-0 dot-bg opacity-30 pointer-events-none" />
        <div className="relative max-w-5xl mx-auto text-center reveal">
          <span className="tag-mono mb-4 sm:mb-5 !border-white !text-white !bg-transparent">Free · No sign-up · No credit card</span>
          <h2 className="font-display text-[44px] sm:text-7xl lg:text-8xl font-black tracking-tighter leading-[0.9] mt-4 sm:mt-5">
            Stop plotting.<br />
            <span className="bg-[#d1ff36] text-[#002fa7] px-2 sm:px-3 box-decoration-clone">Start seeing.</span>
          </h2>
          <p className="mt-5 sm:mt-6 max-w-xl mx-auto text-[15px] sm:text-lg text-white/80 font-medium">
            Drop a file. See dashboards. The whole journey takes less than a minute.
          </p>
          <div className="mt-7 sm:mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3">
            <button onClick={onPick} className="btn-brutal btn-brutal-yellow !px-5 sm:!px-7 !py-3.5 sm:!py-4 text-sm h-[52px]" data-testid="big-cta-upload">
              <Upload className="w-4 h-4" /> Upload your file
            </button>
            <button onClick={handleSample} className="btn-brutal !bg-white !text-[#002fa7] !border-white hover:!bg-[#d1ff36] !px-5 sm:!px-7 !py-3.5 sm:!py-4 text-sm h-[52px]" data-testid="big-cta-sample">
              <PlayCircle className="w-4 h-4" /> Try sample data
            </button>
            <button onClick={() => scrollTo('demo')} className="btn-brutal !bg-transparent !border-white !text-white hover:!bg-white hover:!text-[#002fa7] h-[52px]" data-testid="big-cta-demo">
              Replay demo
            </button>
          </div>
        </div>
      </section>

      {/* ─────────── FOOTER ─────────── */}
      <footer className="bg-[#0a0a0a] text-[#f4f4f0] px-4 sm:px-6 lg:px-8 py-10 sm:py-20" data-testid="footer">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 mb-8 sm:mb-12">
            <div className="col-span-2">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 bg-[#d1ff36] text-[#0a0a0a] flex items-center justify-center font-display font-black">◆</div>
                <span className="font-display font-extrabold text-base sm:text-lg">DataViz<span className="text-[#d1ff36]">/</span>Studio</span>
              </div>
              <p className="text-[#a1a1aa] text-sm max-w-sm font-medium leading-relaxed">
                Drop a file, get eight live dashboards. Built for analysts, founders and anyone who&apos;s tired of building charts by hand.
              </p>
            </div>

            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-[#d1ff36] mb-3 sm:mb-4">Product</div>
              <ul className="space-y-2 text-sm text-[#d4d4d8]">
                <li><button onClick={() => scrollTo('features')} className="hover:text-[#d1ff36]">Features</button></li>
                <li><button onClick={() => scrollTo('demo')} className="hover:text-[#d1ff36]">Live demo</button></li>
                <li><button onClick={() => scrollTo('how')} className="hover:text-[#d1ff36]">How it works</button></li>
              </ul>
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-[#d1ff36] mb-3 sm:mb-4">Resources</div>
              <ul className="space-y-2 text-sm text-[#d4d4d8]">
                <li><button onClick={handleSample} className="hover:text-[#d1ff36]" data-testid="footer-sample">Sample CSV</button></li>
                <li><span className="hover:text-[#d1ff36] cursor-pointer">Documentation</span></li>
                <li><span className="hover:text-[#d1ff36] cursor-pointer">Changelog</span></li>
              </ul>
            </div>
          </div>

          {/* Massive logomark */}
          <div className="border-y-2 border-[#f4f4f0]/20 py-5 sm:py-10 mb-5 sm:mb-8 overflow-hidden">
            <div className="font-display font-black tracking-tighter leading-none text-[20vw] sm:text-[14vw] lg:text-[10rem] whitespace-nowrap text-center">
              DATAVIZ<span className="text-[#d1ff36]">.</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 font-mono text-[9px] sm:text-[10px] uppercase tracking-widest text-[#a1a1aa]">
            <div>© {new Date().getFullYear()} DataViz Studio · v9.0</div>
            <div className="flex gap-4 sm:gap-5">
              <span>Privacy</span>
              <span>Terms</span>
              <span>Contact</span>
            </div>
          </div>
        </div>
      </footer>

      {/* ─────────── MOBILE STICKY CTA BAR (matches Dashboard footer band) ─────────── */}
      <div
        data-testid="mobile-cta-bar"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 border-t-2 border-[var(--foreground)] bg-[var(--background)]/95 backdrop-blur-[14px] px-3 py-2.5"
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.14em] px-2 py-1.5 border-2 border-[var(--foreground)] bg-[var(--c2)] text-[#111] flex-shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00a86b] animate-blink" />
            FREE
          </span>
          <button
            onClick={onPick}
            data-testid="mobile-sticky-upload"
            className="flex-1 inline-flex items-center justify-center gap-1.5 h-[42px] border-2 border-[var(--foreground)] bg-[#002fa7] text-white font-display font-extrabold text-[12px] uppercase tracking-[0.08em]"
          >
            <Upload className="w-3.5 h-3.5" /> Upload
          </button>
          <button
            onClick={handleSample}
            data-testid="mobile-sticky-sample"
            className="flex-1 inline-flex items-center justify-center gap-1.5 h-[42px] border-2 border-[var(--foreground)] bg-[var(--c2)] text-[#111] font-display font-extrabold text-[12px] uppercase tracking-[0.08em]"
          >
            <Sparkles className="w-3.5 h-3.5" /> Sample
          </button>
        </div>
      </div>
    </div>
  )
}
