'use client'

import { useEffect } from 'react'
import { Chart as ChartJS } from 'chart.js'
import { HoverTooltipPlugin, hideHoverTooltip } from '@/lib/hover-tooltip'

let registered = false

/**
 * Mount once at the app root (e.g. in `app/layout.tsx`).
 * - Registers the global Chart.js plugin that powers the explain-on-hover tooltip.
 * - Charts WITH explainData get our custom DOM tooltip (built-in tooltip is suppressed
 *   per-chart via the plugin's beforeTooltipDraw hook).
 * - Charts WITHOUT explainData continue to use Chart.js's native tooltip.
 * - Hides the tooltip on scroll / route change.
 */
export function HoverTooltipHost() {
  useEffect(() => {
    if (registered) return
    registered = true

    // Register plugin globally — applies to every chart instance on the page.
    ChartJS.register(HoverTooltipPlugin)

    // NOTE: We do NOT disable Chart.js's built-in tooltip globally here.
    // The plugin's `beforeTooltipDraw` hook handles suppression per-chart:
    // charts with a data-dv-hover-id get our custom tooltip;
    // charts without one fall back to Chart.js's native tooltip.

    const onScroll = () => hideHoverTooltip()
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    window.addEventListener('blur', onScroll)

    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true } as EventListenerOptions)
      window.removeEventListener('blur', onScroll)
    }
  }, [])

  return null
}
