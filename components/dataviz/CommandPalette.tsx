'use client'

import { useEffect, useMemo, useRef, useState, useCallback } from 'react'
import { Command } from 'cmdk'
import { useTheme } from 'next-themes'
import { useDataViz } from '@/lib/dataviz-store'
import { DASHBOARD_TABS, DashboardTab } from '@/lib/dataviz-types'
import { exportToCSV } from '@/lib/dataviz-utils'

/* ---------- Types ---------- */
interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onOpenAi?: () => void
  onOpenReport?: () => void
  onOpenFormula?: () => void
  onOpenExport?: () => void
}

interface RecentItem {
  id: string
  label: string
  group: string
  ts: number
}

const RECENT_KEY = 'dvs_recent_commands_v1'
const MAX_RECENT = 6

/* ---------- Tab accent colors (mirrors TabsBar) ---------- */
const TAB_ACCENT: Record<string, string> = {
  summary: '#002fa7',
  overview: '#d1ff36',
  trends: '#ff5c39',
  segments: '#6e3ff7',
  statistics: '#f5c542',
  correlations: '#06b6d4',
  rankings: '#ec4899',
  explorer: '#00a86b',
  timeline: '#8b5cff',
  'custom-views': '#ff9a00',
}

/* ---------- Tiny inline icon set (no extra deps) ---------- */
const Icon = ({ name, className = 'w-4 h-4' }: { name: string; className?: string }) => {
  const common = {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
  }
  switch (name) {
    case 'search':
      return <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
    case 'arrow':
      return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    case 'filter':
      return <svg {...common}><path d="M3 5h18M6 12h12M10 19h4" /></svg>
    case 'download':
      return <svg {...common}><path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" /></svg>
    case 'spark':
      return <svg {...common}><path d="M12 3l1.7 6.3L20 11l-6.3 1.7L12 19l-1.7-6.3L4 11l6.3-1.7z" /></svg>
    case 'doc':
      return <svg {...common}><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><path d="M14 3v6h6" /></svg>
    case 'fx':
      return <svg {...common}><path d="M6 4h12M6 12h8M6 20h6" /></svg>
    case 'refresh':
      return <svg {...common}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
    case 'sun':
      return <svg {...common}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5" /></svg>
    case 'moon':
      return <svg {...common}><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
    case 'clock':
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
    case 'close':
      return <svg {...common}><path d="M18 6 6 18M6 6l12 12" /></svg>
    case 'chart':
      return <svg {...common}><path d="M3 3v18h18" /><path d="M7 14l3-3 3 3 5-5" /></svg>
    case 'tab':
      return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 10h18" /></svg>
    default:
      return null
  }
}

/* ---------- Recent commands (localStorage) ---------- */
function loadRecent(): RecentItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : []
  } catch {
    return []
  }
}
function saveRecent(item: { id: string; label: string; group: string }) {
  if (typeof window === 'undefined') return
  try {
    const list = loadRecent().filter((r) => r.id !== item.id)
    list.unshift({ ...item, ts: Date.now() })
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, MAX_RECENT)))
  } catch {
    /* ignore */
  }
}

/* ============================================================ */
export function CommandPalette({
  open,
  onClose,
  onOpenAi,
  onOpenReport,
  onOpenFormula,
  onOpenExport,
}: CommandPaletteProps) {
  const {
    setCurrentTab,
    columns,
    rawData,
    filteredData,
    fileName,
    filterState,
    setFilter,
    clearFilters,
    resetApp,
  } = useDataViz()

  const { resolvedTheme, setTheme } = useTheme()
  const [search, setSearch] = useState('')
  const [recent, setRecent] = useState<RecentItem[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  /* Refresh recent + reset search every open */
  useEffect(() => {
    if (open) {
      setRecent(loadRecent())
      setSearch('')
      // focus shortly after mount for transition
      const t = setTimeout(() => inputRef.current?.focus(), 60)
      return () => clearTimeout(t)
    }
  }, [open])

  /* Lock body scroll when open (mobile-friendly) */
  useEffect(() => {
    if (typeof document === 'undefined') return
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  /* ESC to close */
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  const runCommand = useCallback(
    (id: string, label: string, group: string, action: () => void) => {
      saveRecent({ id, label, group })
      action()
      onClose()
    },
    [onClose],
  )

  /* ---------- Build dynamic filter suggestions from data ---------- */
  type FilterSuggestion = { col: string; val: string }
  const filterSuggestions = useMemo<FilterSuggestion[]>(() => {
    if (!rawData.length) return []
    const cols = [...columns.cat, ...columns.dt].slice(0, 4)
    const out: FilterSuggestion[] = []
    cols.forEach((col) => {
      const seen = new Set<string>()
      for (const row of rawData) {
        const v = row[col]
        if (v == null || v === '') continue
        const s = String(v)
        if (seen.has(s)) continue
        seen.add(s)
        if (seen.size > 6) break
        out.push({ col, val: s })
      }
    })
    return out
  }, [rawData, columns])

  /* ---------- Recent index for quick lookup ---------- */
  const recentIds = useMemo(() => new Set(recent.map((r) => r.id)), [recent])

  const handleExportFiltered = useCallback(() => {
    exportToCSV(filteredData, `filtered_${fileName.replace(/\.[^.]+$/, '')}.csv`)
  }, [filteredData, fileName])

  const handleExportFull = useCallback(() => {
    exportToCSV(rawData, `full_${fileName.replace(/\.[^.]+$/, '')}.csv`)
  }, [rawData, fileName])

  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  }, [resolvedTheme, setTheme])

  if (!open) return null

  /* Find recent items in their full form to render */
  const recentRendered = recent.slice(0, MAX_RECENT)

  return (
    <div
      data-testid="command-palette-root"
      className="fixed inset-0 z-[400]"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      {/* Backdrop */}
      <div
        data-testid="command-palette-backdrop"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[3px] cmdk-fade-in"
      />

      {/* Container — mobile bottom sheet, desktop top-centered */}
      <div className="absolute inset-x-0 bottom-0 sm:top-[10vh] sm:inset-x-0 sm:bottom-auto flex sm:justify-center pointer-events-none">
        <div
          data-testid="command-palette"
          className="pointer-events-auto w-full sm:w-[640px] sm:max-w-[92vw] h-[88vh] sm:h-auto sm:max-h-[70vh] bg-[var(--aurora-card-strong)] border border-[var(--aurora-line)] sm:rounded-2xl rounded-t-3xl shadow-2xl overflow-hidden flex flex-col cmdk-rise-mobile sm:cmdk-rise-desktop"
          style={{
            backdropFilter: 'blur(28px) saturate(160%)',
            WebkitBackdropFilter: 'blur(28px) saturate(160%)',
          }}
        >
          {/* Mobile drag handle */}
          <div className="sm:hidden pt-2.5 pb-1.5 flex justify-center flex-shrink-0">
            <div
              onClick={onClose}
              className="w-10 h-[5px] rounded-full bg-[var(--aurora-line)] hover:bg-[var(--aurora-mute)] transition-colors cursor-pointer"
              aria-hidden
            />
          </div>

          <Command
            shouldFilter
            className="flex-1 flex flex-col min-h-0"
            label="Command Palette"
          >
            {/* Search input row */}
            <div className="flex items-center gap-3 px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[var(--aurora-line)] flex-shrink-0">
              <span className="text-[var(--aurora-mute)] flex-shrink-0">
                <Icon name="search" className="w-[18px] h-[18px]" />
              </span>
              <Command.Input
                ref={inputRef}
                value={search}
                onValueChange={setSearch}
                data-testid="command-palette-input"
                placeholder="Search commands, tabs, filters…"
                className="flex-1 bg-transparent outline-none border-none text-[15px] sm:text-[14px] font-sans text-[var(--aurora-ink)] placeholder:text-[var(--aurora-mute)] py-1"
              />
              <kbd className="hidden sm:inline-flex items-center gap-1 px-2 h-[22px] rounded-md border border-[var(--aurora-line)] bg-[var(--aurora-glass)] font-jb text-[10px] uppercase tracking-[0.16em] text-[var(--aurora-mute)]">
                ESC
              </kbd>
              <button
                onClick={onClose}
                aria-label="Close"
                data-testid="command-palette-close"
                className="sm:hidden flex-shrink-0 w-8 h-8 -mr-1 rounded-full hover:bg-[var(--aurora-glass)] flex items-center justify-center text-[var(--aurora-mute)]"
              >
                <Icon name="close" className="w-4 h-4" />
              </button>
            </div>

            {/* Scrollable list */}
            <Command.List
              data-testid="command-palette-list"
              className="flex-1 overflow-y-auto overscroll-contain px-2 py-2 scroll-touch"
            >
              <Command.Empty className="px-4 py-10 text-center font-jb text-[11px] uppercase tracking-[0.2em] text-[var(--aurora-mute)]">
                No commands match
              </Command.Empty>

              {/* Recent */}
              {!search && recentRendered.length > 0 && (
                <Command.Group
                  heading="Recent"
                  className="cmdk-group"
                  data-testid="cmdk-group-recent"
                >
                  {recentRendered.map((r) => (
                    <Command.Item
                      key={`recent-${r.id}`}
                      value={`recent ${r.label} ${r.group}`}
                      data-testid={`cmdk-recent-${r.id}`}
                      onSelect={() => {
                        // Re-trigger by id
                        rerunById(r.id, {
                          setCurrentTab,
                          setFilter,
                          clearFilters,
                          handleExportFiltered,
                          handleExportFull,
                          onOpenAi,
                          onOpenReport,
                          onOpenFormula,
                          onOpenExport,
                          resetApp,
                          toggleTheme,
                        })
                        saveRecent({ id: r.id, label: r.label, group: r.group })
                        onClose()
                      }}
                    >
                      <ItemRow icon="clock" iconColor="var(--aurora-mute)" label={r.label} hint={r.group} />
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              {/* Navigation — Tabs */}
              <Command.Group heading="Go to" className="cmdk-group" data-testid="cmdk-group-nav">
                {DASHBOARD_TABS.map((tab) => {
                  const id = `nav-${tab.id}`
                  return (
                    <Command.Item
                      key={id}
                      value={`go ${tab.label} ${tab.id} navigate tab dashboard`}
                      data-testid={`cmdk-${id}`}
                      onSelect={() =>
                        runCommand(id, `Go to ${tab.label}`, 'Navigation', () =>
                          setCurrentTab(tab.id as DashboardTab),
                        )
                      }
                    >
                      <ItemRow
                        iconChar={tab.icon}
                        iconColor={TAB_ACCENT[tab.id] || 'var(--aurora-c1)'}
                        label={`Go to ${tab.label}`}
                        hint={recentIds.has(id) ? 'Recent' : tab.id === 'custom-views' ? 'Pinned AI views' : 'Tab'}
                      />
                    </Command.Item>
                  )
                })}
              </Command.Group>

              {/* AI */}
              <Command.Group heading="AI" className="cmdk-group" data-testid="cmdk-group-ai">
                {onOpenAi && (
                  <Command.Item
                    value="ai assistant chat ask question explain analyse"
                    data-testid="cmdk-ai-open"
                    onSelect={() =>
                      runCommand('ai-open', 'Open AI assistant', 'AI', () => onOpenAi())
                    }
                  >
                    <ItemRow icon="spark" iconColor="var(--aurora-c5)" label="Open AI assistant" hint="Ask · explain" />
                  </Command.Item>
                )}
                {onOpenReport && (
                  <Command.Item
                    value="ai intelligence report brief insights"
                    data-testid="cmdk-ai-report"
                    onSelect={() =>
                      runCommand('ai-report', 'Generate AI Report', 'AI', () => onOpenReport())
                    }
                  >
                    <ItemRow icon="doc" iconColor="var(--aurora-c2)" label="Generate AI Report" hint="Intelligence brief" />
                  </Command.Item>
                )}
                {onOpenAi && (
                  <Command.Item
                    value="explain chart visualization current"
                    data-testid="cmdk-ai-explain"
                    onSelect={() =>
                      runCommand('ai-explain', 'Explain current charts', 'AI', () => onOpenAi())
                    }
                  >
                    <ItemRow icon="chart" iconColor="var(--aurora-c4)" label="Explain current charts" hint="Open AI panel" />
                  </Command.Item>
                )}
              </Command.Group>

              {/* Export */}
              <Command.Group heading="Export" className="cmdk-group" data-testid="cmdk-group-export">
                <Command.Item
                  value="export csv filtered download data"
                  data-testid="cmdk-export-filtered"
                  onSelect={() =>
                    runCommand('export-filtered', 'Export filtered CSV', 'Export', handleExportFiltered)
                  }
                >
                  <ItemRow
                    icon="download"
                    iconColor="var(--aurora-c1)"
                    label="Export filtered CSV"
                    hint={`${filteredData.length.toLocaleString()} rows`}
                  />
                </Command.Item>
                <Command.Item
                  value="export csv full all download data"
                  data-testid="cmdk-export-full"
                  onSelect={() =>
                    runCommand('export-full', 'Export full dataset CSV', 'Export', handleExportFull)
                  }
                >
                  <ItemRow
                    icon="download"
                    iconColor="var(--aurora-c6)"
                    label="Export full dataset CSV"
                    hint={`${rawData.length.toLocaleString()} rows`}
                  />
                </Command.Item>
                {onOpenExport && (
                  <Command.Item
                    value="export options modal advanced"
                    data-testid="cmdk-export-modal"
                    onSelect={() =>
                      runCommand('export-modal', 'Open export options', 'Export', () => onOpenExport())
                    }
                  >
                    <ItemRow icon="download" iconColor="var(--aurora-mute)" label="Open export options" hint="Advanced" />
                  </Command.Item>
                )}
              </Command.Group>

              {/* Filters */}
              <Command.Group heading="Filters" className="cmdk-group" data-testid="cmdk-group-filters">
                <Command.Item
                  value="clear filters reset all"
                  data-testid="cmdk-filters-clear"
                  onSelect={() =>
                    runCommand('filters-clear', 'Clear all filters', 'Filters', clearFilters)
                  }
                >
                  <ItemRow icon="filter" iconColor="#ff5c39" label="Clear all filters" hint="Reset" />
                </Command.Item>
                {filterSuggestions.map((f, idx) => {
                  const id = `filter-${f.col}-${f.val}`
                  const isActive = filterState[f.col] === f.val
                  return (
                    <Command.Item
                      key={`${id}-${idx}`}
                      value={`filter ${f.col} ${f.val} apply`}
                      data-testid={`cmdk-${id}`}
                      onSelect={() =>
                        runCommand(id, `Filter ${f.col} = ${f.val}`, 'Filters', () =>
                          setFilter(f.col, f.val),
                        )
                      }
                    >
                      <ItemRow
                        icon="filter"
                        iconColor="var(--aurora-c3)"
                        label={`Filter: ${f.col} = ${f.val}`}
                        hint={isActive ? 'Active' : f.col}
                      />
                    </Command.Item>
                  )
                })}
              </Command.Group>

              {/* Tools */}
              <Command.Group heading="Tools" className="cmdk-group" data-testid="cmdk-group-tools">
                {onOpenFormula && (
                  <Command.Item
                    value="formula builder custom column calculate"
                    data-testid="cmdk-tool-formula"
                    onSelect={() =>
                      runCommand('tool-formula', 'Open Formula Builder', 'Tools', () => onOpenFormula())
                    }
                  >
                    <ItemRow icon="fx" iconColor="var(--aurora-c2)" label="Open Formula Builder" hint="Custom column" />
                  </Command.Item>
                )}
                <Command.Item
                  value="theme toggle dark light appearance"
                  data-testid="cmdk-tool-theme"
                  onSelect={() =>
                    runCommand(
                      'tool-theme',
                      `Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`,
                      'Tools',
                      toggleTheme,
                    )
                  }
                >
                  <ItemRow
                    icon={resolvedTheme === 'dark' ? 'sun' : 'moon'}
                    iconColor="var(--aurora-c4)"
                    label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
                    hint="Toggle"
                  />
                </Command.Item>
                <Command.Item
                  value="new file reset upload start over"
                  data-testid="cmdk-tool-new"
                  onSelect={() => runCommand('tool-new', 'New file (reset)', 'Tools', resetApp)}
                >
                  <ItemRow icon="refresh" iconColor="var(--aurora-c3)" label="New file (reset)" hint="Upload again" />
                </Command.Item>
              </Command.Group>
            </Command.List>

            {/* Footer hint bar */}
            <div className="flex-shrink-0 hidden sm:flex items-center justify-between gap-3 px-4 py-2.5 border-t border-[var(--aurora-line)] bg-[var(--aurora-glass)]">
              <div className="flex items-center gap-3 font-jb text-[10px] uppercase tracking-[0.18em] text-[var(--aurora-mute)]">
                <span className="flex items-center gap-1.5">
                  <kbd className="px-1.5 h-[18px] inline-flex items-center rounded border border-[var(--aurora-line)] bg-[var(--aurora-card-strong)] font-jb text-[9px] tracking-[0.12em]">↑↓</kbd>
                  navigate
                </span>
                <span className="flex items-center gap-1.5">
                  <kbd className="px-1.5 h-[18px] inline-flex items-center rounded border border-[var(--aurora-line)] bg-[var(--aurora-card-strong)] font-jb text-[9px] tracking-[0.12em]">↵</kbd>
                  select
                </span>
              </div>
              <div className="font-jb text-[9px] uppercase tracking-[0.2em] text-[var(--aurora-mute)]">
                ⌘K · DataViz Studio
              </div>
            </div>
          </Command>
        </div>
      </div>
    </div>
  )
}

/* ---------- Re-run by id (used for Recent) ---------- */
function rerunById(
  id: string,
  ctx: {
    setCurrentTab: (t: DashboardTab) => void
    setFilter: (col: string, val: string | undefined) => void
    clearFilters: () => void
    handleExportFiltered: () => void
    handleExportFull: () => void
    onOpenAi?: () => void
    onOpenReport?: () => void
    onOpenFormula?: () => void
    onOpenExport?: () => void
    resetApp: () => void
    toggleTheme: () => void
  },
) {
  if (id.startsWith('nav-')) {
    const tab = id.slice(4) as DashboardTab
    ctx.setCurrentTab(tab)
    return
  }
  if (id.startsWith('filter-')) {
    // filter-<col>-<val>
    const rest = id.slice('filter-'.length)
    const idx = rest.indexOf('-')
    if (idx > 0) {
      const col = rest.slice(0, idx)
      const val = rest.slice(idx + 1)
      ctx.setFilter(col, val)
    }
    return
  }
  switch (id) {
    case 'filters-clear':
      ctx.clearFilters()
      return
    case 'export-filtered':
      ctx.handleExportFiltered()
      return
    case 'export-full':
      ctx.handleExportFull()
      return
    case 'export-modal':
      ctx.onOpenExport?.()
      return
    case 'ai-open':
    case 'ai-explain':
      ctx.onOpenAi?.()
      return
    case 'ai-report':
      ctx.onOpenReport?.()
      return
    case 'tool-formula':
      ctx.onOpenFormula?.()
      return
    case 'tool-theme':
      ctx.toggleTheme()
      return
    case 'tool-new':
      ctx.resetApp()
      return
  }
}

/* ---------- Item row sub-component ---------- */
function ItemRow({
  icon,
  iconChar,
  iconColor,
  label,
  hint,
}: {
  icon?: string
  iconChar?: string
  iconColor?: string
  label: string
  hint?: string
}) {
  return (
    <div className="flex items-center gap-3 w-full">
      <div
        className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 text-[15px] font-bold"
        style={{
          background: 'var(--aurora-glass)',
          color: iconColor || 'var(--aurora-ink)',
          border: '1px solid var(--aurora-line)',
        }}
      >
        {iconChar ? <span aria-hidden>{iconChar}</span> : icon ? <Icon name={icon} className="w-[15px] h-[15px]" /> : null}
      </div>
      <span className="flex-1 min-w-0 truncate font-sans text-[14px] sm:text-[13.5px] text-[var(--aurora-ink)] font-medium">
        {label}
      </span>
      {hint && (
        <span className="font-jb text-[9px] uppercase tracking-[0.18em] text-[var(--aurora-mute)] flex-shrink-0">
          {hint}
        </span>
      )}
      <span className="cmdk-arrow text-[var(--aurora-mute)] flex-shrink-0">
        <Icon name="arrow" className="w-3.5 h-3.5" />
      </span>
    </div>
  )
}
