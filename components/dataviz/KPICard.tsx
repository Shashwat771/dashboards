'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CHART_COLORS } from '@/lib/dataviz-types'

interface KPICardProps {
  label: string
  value: string | number
  sub: string
  colorIndex?: number
  color?: string
}

const KPI_PALETTE = [
  '#6366f1', // indigo
  '#06b6d4', // cyan
  '#f43f5e', // rose
  '#a855f7', // violet
  '#10b981', // emerald
  '#ec4899', // pink
  '#f59e0b', // amber
  '#0ea5e9', // sky
]

export function KPICard({ label, value, sub, colorIndex = 0, color }: KPICardProps) {
  const [displayValue, setDisplayValue] = useState('—')
  const valueRef = useRef<HTMLDivElement>(null)
  const cardColor = color || KPI_PALETTE[colorIndex % KPI_PALETTE.length] || CHART_COLORS[colorIndex % CHART_COLORS.length]

  // Decorative sparkline (deterministic per label)
  const sparkBars = useMemo(() => {
    const seed = (label + colorIndex).split('').reduce((a, c) => a + c.charCodeAt(0), 0)
    return Array.from({ length: 14 }, (_, i) => {
      const v = (Math.sin(seed + i * 1.1) + 1) / 2
      return Math.round(20 + v * 70)
    })
  }, [label, colorIndex])

  useEffect(() => {
    const target = String(value)
    const numMatch = target.match(/^-?[\d.]+/)
    if (!numMatch) { setDisplayValue(target); return }
    const raw = parseFloat(numMatch[0])
    if (isNaN(raw)) { setDisplayValue(target); return }
    const suffix = target.replace(/^-?[\d.]+/, '')
    const duration = 900
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const ease = 1 - Math.pow(1 - t, 3)
      const cur = raw * ease
      if (!isFinite(cur)) { setDisplayValue(target); return }
      let disp: string
      const abs = Math.abs(cur)
      if (abs >= 1e9) disp = (cur / 1e9).toFixed(1) + 'B'
      else if (abs >= 1e6) disp = (cur / 1e6).toFixed(1) + 'M'
      else if (abs >= 1e3) disp = (cur / 1e3).toFixed(1) + 'K'
      else if (Number.isInteger(raw)) disp = String(Math.round(cur))
      else disp = cur.toFixed(2)
      setDisplayValue(disp + (suffix && !disp.endsWith(suffix) ? suffix : ''))
      if (t < 1) requestAnimationFrame(tick)
      else setDisplayValue(target)
    }
    requestAnimationFrame(tick)
  }, [value])

  return (
    <div
      data-testid={`kpi-card-${label}`}
      className="group relative aurora-card aurora-rise p-5 overflow-hidden"
      style={{ animationDelay: `${colorIndex * 60}ms` }}
    >
      {/* Aura gradient — bottom right */}
      <div
        className="pointer-events-none absolute -right-16 -bottom-16 w-[200px] h-[200px] rounded-full opacity-[0.16] group-hover:opacity-[0.30] transition-opacity duration-500"
        style={{ background: `radial-gradient(circle, ${cardColor} 0%, transparent 70%)`, filter: 'blur(8px)' }}
      />

      {/* Top accent line */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px] opacity-90"
        style={{ background: `linear-gradient(90deg, transparent, ${cardColor}, transparent)` }}
      />

      <div className="flex items-center justify-between mb-3">
        <span
          className="font-jb text-[10px] font-semibold tracking-[0.14em] uppercase"
          style={{ color: cardColor }}
        >
          {String(colorIndex + 1).padStart(2, '0')} · {label.split(' ').slice(0, 2).join(' ')}
        </span>
        <span
          className="w-2 h-2 rounded-full"
          style={{ background: cardColor, boxShadow: `0 0 10px ${cardColor}` }}
        />
      </div>

      {/* Value */}
      <div
        ref={valueRef}
        className="num-display text-[var(--aurora-ink)] leading-[0.95] mb-1"
        style={{ fontSize: 'clamp(28px, 5vw, 42px)' }}
      >
        {displayValue}
      </div>

      {/* Sub + sparkline */}
      <div className="flex items-end justify-between gap-3 mt-2">
        <div className="text-[11.5px] text-[var(--aurora-mute)] leading-snug font-medium flex-1 min-w-0 truncate">
          {sub}
        </div>
        <div className="flex items-end gap-[2px] h-[28px] flex-shrink-0" aria-hidden>
          {sparkBars.map((h, i) => (
            <span
              key={i}
              className="spark-bar block w-[3px] rounded-sm"
              style={{
                height: `${h}%`,
                background: `linear-gradient(to top, ${cardColor}, ${cardColor}90)`,
                animationDelay: `${i * 35}ms`,
                opacity: 0.55 + (i / sparkBars.length) * 0.45,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

interface KPIRowProps {
  kpis: Array<{
    label: string
    value: string | number
    sub: string
    color?: string
  }>
}

export function KPIRow({ kpis }: KPIRowProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-5">
      {kpis.map((kpi, i) => (
        <KPICard key={kpi.label} {...kpi} colorIndex={i} />
      ))}
    </div>
  )
}