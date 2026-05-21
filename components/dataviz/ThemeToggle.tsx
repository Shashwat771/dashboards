'use client'

import { useEffect, useState } from 'react'
import { useTheme } from 'next-themes'
import { Moon, Sun } from 'lucide-react'

interface ThemeToggleProps {
  className?: string
}

export function ThemeToggle({ className = '' }: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)

  // Avoid hydration mismatch: only render the theme-specific icon after mount
  useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = mounted ? resolvedTheme === 'dark' : true

  const handleToggle = () => {
    setTheme(isDark ? 'light' : 'dark')
  }

  return (
    <button
      type="button"
      data-testid="theme-toggle-button"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Light mode' : 'Dark mode'}
      onClick={handleToggle}
      style={{
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        padding: '6px 10px',
      }}
      className={`inline-flex items-center justify-center text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer ${className}`}
    >
      {mounted ? (
        isDark ? (
          <Moon size={14} strokeWidth={2} />
        ) : (
          <Sun size={14} strokeWidth={2} />
        )
      ) : (
        // placeholder to keep button size stable before mount
        <span style={{ width: 14, height: 14, display: 'inline-block' }} />
      )}
    </button>
  )
}
