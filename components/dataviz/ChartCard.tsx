'use client'

import { ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { CopyChartButton } from './CopyChartButton'
import { ExplainChartButton, ExplainChartData } from './ExplainChartButton'
import { ChartFullscreen } from './ChartFullscreen'
import {
  buildHoverContext,
  registerHoverContext,
  unregisterHoverContext,
} from '@/lib/hover-context'

interface ChartCardProps {
  title: string
  subtitle: string
  tag: string
  children: ReactNode
  height?: number
  className?: string
  fullWidth?: boolean
  headerExtra?: ReactNode
  copyable?: boolean
  accent?: string
  explainData?: ExplainChartData
}

const ACCENT_ROTATION = ['#6366f1', '#06b6d4', '#f43f5e', '#a855f7', '#10b981', '#ec4899', '#f59e0b']

const LONG_PRESS_MS = 500

export function ChartCard({
  title,
  subtitle,
  tag,
  children,
  height = 240,
  className = '',
  fullWidth = false,
  headerExtra,
  copyable = true,
  accent,
  explainData,
}: ChartCardProps) {
  const chartRef = useRef<HTMLDivElement>(null)
  const accentColor = accent || ACCENT_ROTATION[(title.length + (title.charCodeAt(0) || 0)) % ACCENT_ROTATION.length]

  const [fullscreenOpen, setFullscreenOpen] = useState(false)

  // Long-press handling (mobile)
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressStart = useRef<{ x: number; y: number } | null>(null)
  const longPressTriggered = useRef(false)

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
    longPressStart.current = null
  }

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return
    longPressTriggered.current = false
    longPressStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }
    longPressTimer.current = setTimeout(() => {
      longPressTriggered.current = true
      // Haptic feedback when supported
      try {
        const nav = navigator as Navigator & { vibrate?: (pattern: number | number[]) => boolean }
        nav.vibrate?.(12)
      } catch { /* ignore */ }
      setFullscreenOpen(true)
    }, LONG_PRESS_MS)
  }

  const onTouchMove = (e: React.TouchEvent) => {
    if (!longPressStart.current || longPressTriggered.current) return
    const dx = Math.abs(e.touches[0].clientX - longPressStart.current.x)
    const dy = Math.abs(e.touches[0].clientY - longPressStart.current.y)
    if (dx > 10 || dy > 10) clearLongPress()
  }

  const onTouchEnd = () => clearLongPress()
  const onTouchCancel = () => clearLongPress()

  // Suppress contextmenu on long-press so iOS/Android don't show the system sheet
  const onContextMenu = (e: React.MouseEvent) => {
    if (longPressTriggered.current) {
      e.preventDefault()
    }
  }

  const reactId = useId()
  const hoverId = `dv-hover-${reactId.replace(/:/g, '-')}`
  const hoverCtx = useMemo(() => {
    if (!explainData) return null
    if (!explainData.labels || !explainData.values) return null
    if (explainData.labels.length === 0) return null
    try {
      return buildHoverContext(explainData)
    } catch {
      return null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    explainData?.title,
    explainData?.chartType,
    explainData?.xLabel,
    explainData?.yLabel,
    explainData?.labels?.length,
    explainData?.values?.length,
    explainData?.labels?.[0],
    explainData?.labels?.[(explainData?.labels?.length || 1) - 1],
    explainData?.values?.[0],
    explainData?.values?.[(explainData?.values?.length || 1) - 1],
  ])

  useEffect(() => {
    if (!hoverCtx) return
    registerHoverContext(hoverId, hoverCtx, accentColor)
    return () => unregisterHoverContext(hoverId)
  }, [hoverId, hoverCtx, accentColor])

  return (
    <>
      <div
        data-testid={`chart-card-${title}`}
        data-dv-hover-id={hoverCtx ? hoverId : undefined}
        className={`group relative aurora-card aurora-rise p-3.5 sm:p-5 overflow-hidden ${fullWidth ? 'col-span-full' : ''} ${className}`}
      >
        {/* Glow aura */}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -right-24 w-[260px] h-[260px] rounded-full opacity-[0.10] group-hover:opacity-[0.20] transition-opacity duration-500"
          style={{ background: `radial-gradient(circle, ${accentColor} 0%, transparent 70%)`, filter: 'blur(24px)' }}
        />

        {/* Top gradient line */}
        <div
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{ background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)` }}
        />

        {/* Header */}
        <div className="mb-3 sm:mb-4">
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-1.5">
                <span
                  className="w-1.5 h-5 rounded-full flex-shrink-0"
                  style={{ background: accentColor, boxShadow: `0 0 8px ${accentColor}` }}
                />
                <div className="font-sora text-[14px] sm:text-[15.5px] font-bold text-[var(--aurora-ink)] tracking-tight leading-tight truncate">
                  {title}
                </div>
              </div>
              <div className="font-jb text-[10px] uppercase tracking-[0.12em] text-[var(--aurora-mute)] pl-3.5 truncate">
                {subtitle}
              </div>
            </div>
            <span
              className="hidden sm:inline-flex font-jb text-[9.5px] uppercase tracking-[0.12em] font-bold px-2.5 py-1 rounded-full flex-shrink-0"
              style={{
                background: `${accentColor}1a`,
                color: accentColor,
                border: `1px solid ${accentColor}55`,
              }}
            >
              {tag}
            </span>
          </div>

          {/* Action row */}
          <div className="flex items-center gap-1.5 mt-2.5 sm:mt-2 pl-3.5 flex-wrap">
            <span
              className="sm:hidden font-jb text-[9px] uppercase tracking-[0.12em] font-bold px-2 py-[3px] rounded-full flex-shrink-0"
              style={{
                background: `${accentColor}1a`,
                color: accentColor,
                border: `1px solid ${accentColor}55`,
              }}
            >
              {tag}
            </span>
            {headerExtra}
            <ExplainChartButton data={explainData || { title, subtitle, chartType: tag }} />
            {copyable && <CopyChartButton targetRef={chartRef} />}
            {/* Mobile-only expand button */}
            <button
              type="button"
              data-testid={`chart-fullscreen-btn-${title}`}
              onClick={() => setFullscreenOpen(true)}
              title="Open fullscreen"
              aria-label="Open chart fullscreen"
              className="sm:hidden font-mono text-[9px] uppercase tracking-[0.12em] font-bold px-[8px] py-[6px] border-2 border-[var(--foreground)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[#002fa7] hover:text-white transition-colors flex items-center gap-1"
              style={{ boxShadow: '2px 2px 0 0 var(--foreground)' }}
            >
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3h7M3 3v7M21 3h-7M21 3v7M3 21h7M3 21v-7M21 21h-7M21 21v-7" />
              </svg>
              <span>Expand</span>
            </button>
          </div>
        </div>

        {/* Chart body — long-press anywhere on chart to open fullscreen */}
        <div
          ref={chartRef}
          className="relative w-full select-none"
          style={{ height, WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchCancel}
          onContextMenu={onContextMenu}
        >
          {children}
        </div>
      </div>

      {/* Fullscreen modal — re-renders the same children at full viewport size */}
      <ChartFullscreen
        isOpen={fullscreenOpen}
        onClose={() => setFullscreenOpen(false)}
        title={title}
        subtitle={subtitle}
        tag={tag}
        accentColor={accentColor}
      >
        {children}
      </ChartFullscreen>
    </>
  )
}

interface ChartGridProps {
  children: ReactNode
  columns?: 1 | 2 | 3 | '2-1' | '1-2'
}

export function ChartGrid({ children, columns = 2 }: ChartGridProps) {
  const gridClasses = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    '2-1': 'grid-cols-1 sm:[grid-template-columns:2fr_1fr]',
    '1-2': 'grid-cols-1 sm:[grid-template-columns:1fr_2fr]',
  }
  return (
    <div className={`grid ${gridClasses[columns]} gap-3 sm:gap-4 mb-4`}>
      {children}
    </div>
  )
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <div className="editorial-heading">
      <span className="num">— Section</span>
      <span className="label">{children}</span>
      <span className="rule" />
    </div>
  )
}

interface InsightBoxProps {
  type: 'pos' | 'warn' | 'info' | 'crit'
  head: string
  children: ReactNode
}

export function InsightBox({ type, head, children }: InsightBoxProps) {
  const styles = {
    pos:  { c: '#10b981', label: 'Positive' },
    warn: { c: '#f59e0b', label: 'Watch' },
    info: { c: '#6366f1', label: 'Info' },
    crit: { c: '#f43f5e', label: 'Critical' },
  }
  const s = styles[type]

  return (
    <div
      data-testid={`insight-${type}`}
      className="aurora-card aurora-rise relative overflow-hidden p-4 sm:p-5"
    >
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.06]"
        style={{ background: `radial-gradient(circle at 0% 0%, ${s.c} 0%, transparent 60%)` }}
      />
      <div className="relative">
        <div className="flex items-center gap-2 mb-2">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ background: s.c, boxShadow: `0 0 10px ${s.c}` }}
          />
          <span
            className="font-jb text-[10px] uppercase tracking-[0.16em] font-bold"
            style={{ color: s.c }}
          >
            {s.label} · {head}
          </span>
        </div>
        <div className="text-[12.5px] leading-[1.55] text-[var(--aurora-ink-2)]">
          {children}
        </div>
      </div>
    </div>
  )
}

export function InsightsGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-3">
      {children}
    </div>
  )
}
