'use client'

import { useDataViz } from '@/lib/dataviz-store'
import { DASHBOARD_TABS, DashboardTab } from '@/lib/dataviz-types'

/* Bold per-tab accent colors */
const TAB_ACCENTS: Record<string, string> = {
  summary:      '#002fa7', // Klein Blue
  overview:     '#d1ff36', // Chartreuse
  trends:       '#ff5c39', // Cinnabar
  segments:     '#6e3ff7', // Indigo violet
  statistics:   '#f5c542', // Solar
  correlations: '#06b6d4', // Cyan
  rankings:     '#ec4899', // Pink
  explorer:     '#00a86b', // Emerald
  timeline:     '#8b5cff', // Violet
  'custom-views': '#ff9a00', // Amber — Pinned AI Views
  'ai-studio':    '#7c3aed', // Deep violet — AI Studio
}

export function TabsBar() {
  const { currentTab, setCurrentTab } = useDataViz()

  return (
    <div className="relative tabs-fade-edges">
      <div
        data-testid="tabs-bar"
        className="bg-[var(--background-2)] border-b-2 border-[var(--foreground)] px-[var(--px)] flex gap-0 overflow-x-auto scroll-touch scrollbar-none snap-x snap-mandatory"
      >
        {DASHBOARD_TABS.map((tab) => {
          const active = currentTab === tab.id
          const accent = TAB_ACCENTS[tab.id] || '#002fa7'
          const isLight = tab.id === 'overview' || tab.id === 'statistics' || tab.id === 'custom-views'

          return (
            <button
              data-testid={`tab-${tab.id}`}
              key={tab.id}
              onClick={() => setCurrentTab(tab.id as DashboardTab)}
              className={`group relative px-[14px] sm:px-[18px] py-[14px] sm:py-[14px] font-display text-[11px] sm:text-[12px] font-bold uppercase tracking-[0.1em] whitespace-nowrap select-none flex items-center gap-[7px] flex-shrink-0 transition-colors duration-150 snap-start min-h-[44px] ${
                active
                  ? 'text-[var(--foreground)]'
                  : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)]'
              }`}
              style={{
                background: active ? accent : 'transparent',
                color: active ? (isLight ? '#111' : '#fff') : undefined,
                borderRight: '2px solid var(--foreground)',
              }}
            >
              <span
                className={`absolute left-0 right-0 bottom-[-2px] h-[3px] transition-all ${active ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'}`}
                style={{ background: active ? 'var(--foreground)' : accent }}
              />
              <span className="text-[14px] sm:text-[14px] leading-none">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
