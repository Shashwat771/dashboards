'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useDataViz } from '@/lib/dataviz-store'
import {
  listPinned,
  subscribePinnedViews,
  unpinView,
  renameView,
  reorderView,
  type PinnedView,
} from '@/lib/pinned-views'
import { loadDataset, runSql, type SqlResult } from '@/lib/duckdb-client'
import { pickChart } from '@/lib/ai-chart-picker'
import { renderSqlChart } from '../AiSqlResult'

interface CustomViewsDashboardProps {
  onOpenAi: () => void
}

type CardStatus =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; result: SqlResult; chart: ReturnType<typeof pickChart> }
  | { kind: 'error'; message: string }

interface CardProps {
  view: PinnedView
  index: number
  total: number
  datasetReady: boolean
  signature: string
  onRefreshAll: number
}

function ViewCard({ view, index, total, datasetReady, signature, onRefreshAll }: CardProps) {
  const [status, setStatus] = useState<CardStatus>({ kind: 'idle' })
  const [editing, setEditing] = useState(false)
  const [draftTitle, setDraftTitle] = useState(view.title)
  const [showSql, setShowSql] = useState(false)
  const [refreshToken, setRefreshToken] = useState(0)
  const cancelledRef = useRef(false)

  // Reset draft when title changes externally
  useEffect(() => {
    setDraftTitle(view.title)
  }, [view.title])

  // Run SQL when: dataset changes, filter signature changes, manual refresh, global refresh, view sql/id changes.
  useEffect(() => {
    cancelledRef.current = false
    if (!datasetReady) {
      setStatus({ kind: 'idle' })
      return
    }
    setStatus({ kind: 'loading' })
    ;(async () => {
      try {
        const result = await runSql(view.sql)
        if (cancelledRef.current) return
        const plan = pickChart(result.columns, result.rows, {
          chart: view.chart,
          x: view.x,
          y: view.y,
        })
        setStatus({ kind: 'ready', result, chart: plan })
      } catch (err) {
        if (cancelledRef.current) return
        setStatus({
          kind: 'error',
          message: err instanceof Error ? err.message : String(err),
        })
      }
    })()
    return () => {
      cancelledRef.current = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetReady, signature, view.sql, view.id, refreshToken, onRefreshAll])

  const handleSaveTitle = () => {
    const next = draftTitle.trim()
    if (next && next !== view.title) renameView(view.id, next)
    setEditing(false)
  }

  const handleDelete = () => {
    if (typeof window !== 'undefined' && !window.confirm(`Delete pinned view "${view.title}"?`)) return
    unpinView(view.id)
  }

  return (
    <div
      data-testid={`custom-view-card-${view.id}`}
      className="bg-[var(--surface)] border-2 border-[var(--foreground)] rounded-[var(--radius-2)] shadow-[4px_4px_0_var(--foreground)] flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2 border-b-2 border-[var(--foreground)] bg-[var(--background-2)]">
        <span className="font-mono text-[10px] text-[var(--foreground-dim)] font-bold">
          #{index + 1}
        </span>
        {editing ? (
          <input
            data-testid={`custom-view-rename-input-${view.id}`}
            autoFocus
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={handleSaveTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSaveTitle()
              if (e.key === 'Escape') {
                setDraftTitle(view.title)
                setEditing(false)
              }
            }}
            className="flex-1 bg-[var(--surface-2)] border border-[var(--c1)] rounded-[var(--radius)] px-2 py-0.5 font-display font-bold text-[13px] text-[var(--foreground)] outline-none"
          />
        ) : (
          <button
            data-testid={`custom-view-title-${view.id}`}
            onClick={() => setEditing(true)}
            title="Click to rename"
            className="flex-1 text-left font-display font-extrabold text-[13px] text-[var(--foreground)] truncate hover:text-[var(--c1)]"
          >
            {view.title}
          </button>
        )}
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            data-testid={`custom-view-up-${view.id}`}
            disabled={index === 0}
            onClick={() => reorderView(view.id, -1)}
            title="Move up"
            className="w-6 h-6 flex items-center justify-center border border-[var(--border)] rounded-[var(--radius)] text-[var(--foreground-dim)] hover:text-[var(--c1)] hover:border-[var(--c1)] disabled:opacity-30 disabled:cursor-not-allowed text-[11px]"
          >
            ▲
          </button>
          <button
            data-testid={`custom-view-down-${view.id}`}
            disabled={index === total - 1}
            onClick={() => reorderView(view.id, 1)}
            title="Move down"
            className="w-6 h-6 flex items-center justify-center border border-[var(--border)] rounded-[var(--radius)] text-[var(--foreground-dim)] hover:text-[var(--c1)] hover:border-[var(--c1)] disabled:opacity-30 disabled:cursor-not-allowed text-[11px]"
          >
            ▼
          </button>
          <button
            data-testid={`custom-view-refresh-${view.id}`}
            onClick={() => setRefreshToken((t) => t + 1)}
            title="Re-run SQL"
            className="w-6 h-6 flex items-center justify-center border border-[var(--border)] rounded-[var(--radius)] text-[var(--foreground-dim)] hover:text-[var(--c1)] hover:border-[var(--c1)] text-[11px]"
          >
            🔄
          </button>
          <button
            data-testid={`custom-view-delete-${view.id}`}
            onClick={handleDelete}
            title="Delete"
            className="w-6 h-6 flex items-center justify-center border border-[var(--border)] rounded-[var(--radius)] text-[var(--foreground-dim)] hover:text-[var(--c2)] hover:border-[var(--c2)] text-[11px]"
          >
            ✕
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 flex-1 min-h-[260px]">
        {status.kind === 'idle' && (
          <div className="h-full flex items-center justify-center font-mono text-[11px] text-[var(--foreground-dim)]">
            Load a dataset to run this view.
          </div>
        )}
        {status.kind === 'loading' && (
          <div className="h-full flex items-center justify-center gap-2">
            <div className="flex gap-1">
              {[0, 150, 300].map((d) => (
                <div
                  key={d}
                  className="w-1.5 h-1.5 bg-[var(--c1)] rounded-full animate-bounce"
                  style={{ animationDelay: `${d}ms` }}
                />
              ))}
            </div>
            <span className="font-mono text-[10px] text-[var(--foreground-dim)]">
              Running SQL…
            </span>
          </div>
        )}
        {status.kind === 'error' && (
          <div
            data-testid={`custom-view-error-${view.id}`}
            className="h-full flex flex-col items-center justify-center text-center px-2"
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--c2)] mb-1">
              Query failed
            </div>
            <div className="font-mono text-[10.5px] text-[var(--foreground-muted)] leading-[1.5] break-words">
              {status.message}
            </div>
          </div>
        )}
        {status.kind === 'ready' && (
          <div data-testid={`custom-view-chart-${view.id}`}>
            {renderSqlChart(status.chart.chart, status.chart.x, status.chart.y, status.result)}
          </div>
        )}
      </div>

      {/* Footer meta */}
      <div className="px-3 py-2 border-t border-[var(--border)] bg-[var(--background-3)] flex items-center justify-between gap-2 flex-wrap">
        <div className="font-mono text-[9.5px] text-[var(--foreground-dim)] truncate">
          {status.kind === 'ready' ? (
            <>
              {status.result.rowCount} row{status.result.rowCount === 1 ? '' : 's'} ·{' '}
              {status.result.elapsedMs.toFixed(0)}ms · {status.chart.chart}
            </>
          ) : (
            <>chart: {view.chart}</>
          )}
        </div>
        <button
          data-testid={`custom-view-sql-toggle-${view.id}`}
          onClick={() => setShowSql((v) => !v)}
          className="font-mono text-[9.5px] text-[var(--foreground-dim)] hover:text-[var(--c1)] flex-shrink-0"
        >
          {showSql ? '▾ Hide SQL' : '▸ View SQL'}
        </button>
      </div>
      {showSql && (
        <pre
          data-testid={`custom-view-sql-${view.id}`}
          className="bg-[var(--surface-2)] border-t border-[var(--border)] p-2 font-mono text-[10px] text-[var(--foreground-muted)] overflow-x-auto whitespace-pre-wrap break-words max-h-[140px]"
        >
          {view.sql}
        </pre>
      )}
    </div>
  )
}

export function CustomViewsDashboard({ onOpenAi }: CustomViewsDashboardProps) {
  const store = useDataViz()
  const [views, setViews] = useState<PinnedView[]>([])
  const [datasetReady, setDatasetReady] = useState(false)
  const [globalRefresh, setGlobalRefresh] = useState(0)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Sync pinned views from localStorage; subscribe to changes.
  useEffect(() => {
    setViews(listPinned())
    return subscribePinnedViews(() => setViews(listPinned()))
  }, [])

  // A compact signature that changes whenever the filtered dataset changes.
  const datasetSig = useMemo(
    () =>
      `${store.fileName}|${store.filteredData.length}|${store.columns.all.join(',')}|${JSON.stringify(
        store.filterState
      )}|${store.outlierExcluded ? '1' : '0'}`,
    [
      store.fileName,
      store.filteredData.length,
      store.columns.all,
      store.filterState,
      store.outlierExcluded,
    ]
  )

  // Re-load DuckDB whenever the working dataset changes.
  useEffect(() => {
    let cancelled = false
    if (!store.filteredData.length) {
      setDatasetReady(false)
      return
    }
    setDatasetReady(false)
    setLoadError(null)
    ;(async () => {
      try {
        await loadDataset(store.filteredData, store.columns.all, store.fileName)
        if (!cancelled) setDatasetReady(true)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : String(err))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [datasetSig, store.filteredData, store.columns.all, store.fileName])

  const refreshAll = useCallback(() => setGlobalRefresh((t) => t + 1), [])

  const hasData = store.filteredData.length > 0
  const hasViews = views.length > 0

  return (
    <div data-testid="custom-views-dashboard" className="space-y-4">
      {/* Header strip */}
      <div className="bg-[var(--surface)] border-2 border-[var(--foreground)] rounded-[var(--radius-2)] shadow-[4px_4px_0_var(--foreground)] p-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div className="font-display text-[18px] font-extrabold text-[var(--foreground)] flex items-center gap-2">
            <span>📌 My Views</span>
            <span className="bg-[#ff9a00] text-[#111] font-mono text-[9px] font-bold tracking-widest uppercase px-2 py-0.5 rounded-full border-2 border-[var(--foreground)]">
              {views.length} pinned
            </span>
          </div>
          <div className="text-[11.5px] text-[var(--foreground-muted)] mt-1">
            Every pinned AI answer lives here. Cards re-run their SQL whenever filters change.
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            data-testid="custom-views-refresh-all"
            onClick={refreshAll}
            disabled={!datasetReady || !hasViews}
            className="bg-[var(--surface-2)] border-2 border-[var(--foreground)] rounded-[var(--radius)] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--foreground)] hover:bg-[#ff9a00] hover:text-[#111] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            🔄 Refresh all
          </button>
          <button
            data-testid="custom-views-new"
            onClick={onOpenAi}
            className="bg-[var(--foreground)] text-[var(--background)] rounded-[var(--radius)] px-3 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider hover:opacity-90"
          >
            + Ask & Pin
          </button>
        </div>
      </div>

      {loadError && (
        <div
          data-testid="custom-views-load-error"
          className="bg-[rgba(242,80,106,0.08)] border-2 border-[var(--c2)] rounded-[var(--radius-2)] p-3 font-mono text-[11px] text-[var(--c2)]"
        >
          ⚠️ Failed to load data into DuckDB: {loadError}
        </div>
      )}

      {!hasData && (
        <div
          data-testid="custom-views-empty-nodata"
          className="bg-[var(--surface)] border-2 border-dashed border-[var(--border-2)] rounded-[var(--radius-2)] p-10 text-center"
        >
          <div className="font-display text-[16px] font-extrabold text-[var(--foreground)] mb-2">
            No dataset loaded
          </div>
          <div className="text-[12px] text-[var(--foreground-muted)]">
            Upload a CSV or Excel file, then pin AI answers to build your custom dashboard.
          </div>
        </div>
      )}

      {hasData && !hasViews && (
        <div
          data-testid="custom-views-empty-noviews"
          className="bg-[var(--surface)] border-2 border-dashed border-[var(--border-2)] rounded-[var(--radius-2)] p-10 text-center"
        >
          <div className="font-display text-[16px] font-extrabold text-[var(--foreground)] mb-2">
            No pinned views yet
          </div>
          <div className="text-[12px] text-[var(--foreground-muted)] mb-4">
            Use <span className="font-mono font-bold">Ask Your Data</span> to get an AI chart, then tap 📌 Pin to save it here.
          </div>
          <button
            data-testid="custom-views-cta-open-ai"
            onClick={onOpenAi}
            className="bg-gradient-to-r from-[#5b8dee] to-[#9b7ff4] text-white rounded-[var(--radius)] px-4 py-2 font-display font-bold text-[12px] tracking-wide hover:opacity-90"
          >
            Open Ask Your Data
          </button>
        </div>
      )}

      {hasData && hasViews && (
        <div
          data-testid="custom-views-grid"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {views.map((v, i) => (
            <ViewCard
              key={v.id}
              view={v}
              index={i}
              total={views.length}
              datasetReady={datasetReady}
              signature={datasetSig}
              onRefreshAll={globalRefresh}
            />
          ))}
        </div>
      )}
    </div>
  )
}
