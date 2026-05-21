'use client'

import { Insight } from '@/lib/insight-types'
import { useDataViz } from '@/lib/dataviz-store'

const TONE_STYLES: Record<Insight['tone'], { stripe: string; chip: string; chipText: string }> = {
  positive: { stripe: '#00a86b', chip: '#d1ff36', chipText: '#111' },
  warning:  { stripe: '#f5c542', chip: '#f5c542', chipText: '#111' },
  info:     { stripe: '#002fa7', chip: '#002fa7', chipText: '#fff' },
  critical: { stripe: '#ff5c39', chip: '#ff5c39', chipText: '#fff' },
}

const TAB_LABELS: Record<string, string> = {
  summary: 'Summary',
  overview: 'Overview',
  trends: 'Trends',
  segments: 'Segments',
  statistics: 'Statistics',
  correlations: 'Correlations',
  rankings: 'Rankings',
  explorer: 'Explorer',
  timeline: 'Timeline',
}

interface Props {
  insight: Insight
  index: number
}

export function InsightCard({ insight, index }: Props) {
  const { setCurrentTab, setFilter, togglePinInsight, dismissInsight } = useDataViz()
  const tone = TONE_STYLES[insight.tone]

  const handleOpen = () => {
    if (insight.filterCol && insight.filterVal) {
      setFilter(insight.filterCol, insight.filterVal)
    }
    setCurrentTab(insight.targetTab)
    // Small delay so the tab paints first
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }, 50)
  }

  return (
    <div
      data-testid={`insight-card-${insight.kind}`}
      className="group relative bg-[var(--surface)] border-2 border-[var(--foreground)] p-[14px] pt-[12px] flex flex-col gap-[8px] transition-all duration-200 animate-kpi-in hover:translate-x-[-3px] hover:translate-y-[-3px] cursor-pointer overflow-hidden"
      style={{ boxShadow: '4px 4px 0 0 var(--foreground)', animationDelay: `${index * 60}ms` }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.boxShadow = `7px 7px 0 0 ${tone.stripe}` }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.boxShadow = '4px 4px 0 0 var(--foreground)' }}
      onClick={handleOpen}
    >
      {/* Top stripe */}
      <div className="absolute top-0 left-0 right-0 h-[5px]" style={{ background: tone.stripe }} />

      {/* Dismiss / Pin row */}
      <div className="flex items-center justify-between mt-[4px]">
        <div className="flex items-center gap-[6px]">
          <span
            className="font-mono text-[9px] uppercase tracking-[0.14em] font-bold px-[7px] py-[2px] border-2 border-[var(--foreground)]"
            style={{ background: tone.chip, color: tone.chipText }}
          >
            {String(index + 1).padStart(2, '0')}
          </span>
          <span className="text-[18px] leading-none" aria-hidden>{insight.emoji}</span>
        </div>
        <div className="flex items-center gap-[4px]">
          <button
            data-testid={`insight-pin-${insight.kind}`}
            onClick={(e) => { e.stopPropagation(); togglePinInsight(insight.id) }}
            className="w-[22px] h-[22px] border-2 border-[var(--foreground)] bg-[var(--surface)] text-[10px] font-bold leading-none flex items-center justify-center hover:bg-[#f5c542]"
            title={insight.pinned ? 'Unpin' : 'Pin to report'}
            aria-label={insight.pinned ? 'Unpin insight' : 'Pin insight'}
          >
            {insight.pinned ? '★' : '☆'}
          </button>
          <button
            data-testid={`insight-dismiss-${insight.kind}`}
            onClick={(e) => { e.stopPropagation(); dismissInsight(insight.id) }}
            className="w-[22px] h-[22px] border-2 border-[var(--foreground)] bg-[var(--surface)] text-[12px] font-bold leading-none flex items-center justify-center hover:bg-[#ff5c39] hover:text-white"
            title="Dismiss"
            aria-label="Dismiss insight"
          >
            ×
          </button>
        </div>
      </div>

      {/* Big value */}
      {insight.valueLabel && (
        <div
          className="font-display font-extrabold tracking-tight leading-[0.95] text-[var(--foreground)]"
          style={{ fontSize: 'clamp(22px, 3.4vw, 30px)' }}
        >
          {insight.valueLabel}
        </div>
      )}

      {/* Headline */}
      <div className="font-display text-[13px] font-bold text-[var(--foreground)] leading-snug">
        {insight.headline}
      </div>

      {/* Evidence */}
      <div className="text-[11px] leading-[1.45] text-[var(--foreground-muted)] font-medium">
        {insight.evidence}
      </div>

      {/* Open chip */}
      <div className="mt-auto pt-[6px]">
        <span
          className="inline-flex items-center gap-[6px] font-mono text-[9px] uppercase tracking-[0.12em] font-bold px-[8px] py-[4px] border-2 border-[var(--foreground)] bg-[var(--surface)] group-hover:bg-[var(--foreground)] group-hover:text-[var(--surface)] transition-colors"
        >
          → Open in {TAB_LABELS[insight.targetTab] || insight.targetTab}
        </span>
      </div>
    </div>
  )
}
