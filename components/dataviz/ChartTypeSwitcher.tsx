'use client'

import { BarChart3, LineChart, AreaChart, PieChart, ScatterChart, Table } from 'lucide-react'

export type ChartType = 'bar' | 'line' | 'area' | 'pie' | 'scatter' | 'table'

interface ChartTypeSwitcherProps {
  value: ChartType
  onChange: (type: ChartType) => void
  className?: string
}

const OPTIONS: Array<{ type: ChartType; label: string; Icon: typeof BarChart3 }> = [
  { type: 'bar', label: 'Bar', Icon: BarChart3 },
  { type: 'line', label: 'Line', Icon: LineChart },
  { type: 'area', label: 'Area', Icon: AreaChart },
  { type: 'pie', label: 'Pie', Icon: PieChart },
  { type: 'scatter', label: 'Scatter', Icon: ScatterChart },
  { type: 'table', label: 'Table', Icon: Table },
]

export function ChartTypeSwitcher({ value, onChange, className = '' }: ChartTypeSwitcherProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Chart type"
      data-testid="chart-type-switcher"
      style={{
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        borderRadius: '999px',
        padding: '3px',
      }}
      className={`inline-flex items-center gap-[2px] ${className}`}
    >
      {OPTIONS.map(({ type, label, Icon }) => {
        const active = value === type
        return (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            data-testid={`chart-type-${type}`}
            onClick={() => onChange(type)}
            style={{
              background: active ? 'var(--c1)' : 'var(--surface-2)',
              color: active ? '#ffffff' : 'var(--foreground-muted)',
              borderRadius: '999px',
              padding: '5px 9px',
              border: 'none',
              lineHeight: 0,
              cursor: 'pointer',
              transition: 'background 160ms ease, color 160ms ease',
            }}
          >
            <Icon size={13} strokeWidth={2} />
          </button>
        )
      })}
    </div>
  )
}
