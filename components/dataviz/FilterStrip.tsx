'use client'

import { useDataViz } from '@/lib/dataviz-store'

export function FilterStrip() {
  const { columns, rawData, filterState, setFilter, clearFilters, removeFilter } = useDataViz()

  const getUniqueValues = (col: string): string[] => {
    const vals = new Set<string>()
    rawData.forEach(row => {
      const v = row[col]
      if (v != null && v !== '') vals.add(String(v))
    })
    return Array.from(vals).sort().slice(0, 50)
  }

  const activeFilters = Object.entries(filterState).filter(([, val]) => val && val !== '__all__')
  const filterCols = [...columns.cat, ...columns.dt].slice(0, 6)

  return (
    <>
      {/* Filter Strip */}
      <div
        data-testid="filter-strip"
        className="bg-[var(--background)] border-b-2 border-[var(--foreground)] py-[10px] px-[var(--px)] flex flex-col sm:flex-row sm:items-center sm:flex-wrap gap-[10px]"
      >
        <span className="inline-flex items-center gap-[6px] font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--foreground)] font-bold flex-shrink-0">
          <span className="text-[13px] leading-none">▼</span> Filter
        </span>
        {/* Mobile: horizontal scrollable filter pills. Desktop: wrap. */}
        <div className="flex gap-[6px] items-center overflow-x-auto sm:overflow-visible sm:flex-wrap scrollbar-none scroll-touch -mx-[var(--px)] sm:mx-0 px-[var(--px)] sm:px-0 pb-1 sm:pb-0">
          {filterCols.map(col => (
            <select
              key={col}
              data-testid={`filter-select-${col}`}
              value={filterState[col] || '__all__'}
              onChange={(e) => setFilter(col, e.target.value)}
              className="bg-[var(--surface)] border-2 border-[var(--foreground)] rounded-none px-[11px] py-[8px] sm:py-[6px] pr-[28px] font-mono text-[11px] font-medium text-[var(--foreground)] cursor-pointer outline-none transition-all appearance-none max-w-[180px] sm:max-w-full min-w-[120px] flex-shrink-0 hover:bg-[var(--c2)] focus:bg-[var(--c2)] focus:shadow-[3px_3px_0_0_var(--foreground)]"
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23111111'/%3E%3C/svg%3E")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 9px center',
              }}
            >
              <option value="__all__">All {col}</option>
              {getUniqueValues(col).map(val => (
                <option key={val} value={val}>{val}</option>
              ))}
            </select>
          ))}
          <button
            data-testid="filter-clear-btn"
            onClick={clearFilters}
            className="bg-[var(--surface)] border-2 border-[var(--foreground)] px-[11px] py-[8px] sm:py-[6px] font-mono text-[11px] font-bold text-[var(--foreground)] cursor-pointer transition-all flex items-center gap-[5px] whitespace-nowrap flex-shrink-0 hover:bg-[#ff5c39] hover:text-white hover:shadow-[3px_3px_0_0_var(--foreground)]"
          >
            ✕ Clear
          </button>
        </div>
      </div>

      {/* Active Filters Row */}
      {activeFilters.length > 0 && (
        <div
          data-testid="active-filters"
          className="flex gap-[6px] flex-nowrap sm:flex-wrap items-center px-[var(--px)] py-[8px] border-b-2 border-[var(--foreground)] overflow-x-auto sm:overflow-visible scrollbar-none scroll-touch"
          style={{ background: 'repeating-linear-gradient(45deg, rgba(209,255,54,0.18) 0 8px, transparent 8px 16px)' }}
        >
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--foreground)] font-bold flex-shrink-0">
            Active:
          </span>
          {activeFilters.map(([col, val]) => (
            <span
              key={col}
              data-testid={`active-filter-${col}`}
              className="inline-flex items-center gap-[6px] bg-[var(--c2)] border-2 border-[var(--foreground)] px-[9px] py-[3px] font-mono text-[10px] text-[#111] font-semibold flex-shrink-0"
            >
              {col}: <strong>{val}</strong>
              <button
                onClick={() => removeFilter(col)}
                className="bg-[var(--foreground)] text-[var(--c2)] w-[18px] h-[18px] flex items-center justify-center text-[12px] leading-none font-bold hover:bg-[#ff5c39] hover:text-white transition-colors"
                aria-label={`Remove ${col} filter`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </>
  )
}
