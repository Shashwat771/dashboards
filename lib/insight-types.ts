// Types for the Auto-Insights system
// Numbers are computed locally in `insight-scanners.ts`. Gemini only rewrites the copy.

import { DashboardTab } from './dataviz-types'

export type InsightKind =
  | 'top_mover'        // 1. Biggest % change MoM/WoW
  | 'anomaly'          // 2. Z-score > 3
  | 'outliers'         // 3. IQR outlier rows
  | 'correlation'      // 4. Strongest |Pearson r|
  | 'top_performer'    // 5. Leader in primary metric
  | 'biggest_gap'      // 6. Segment with widest spread
  | 'pareto'           // 7. 80/20 dominant categories
  | 'seasonality'      // 8. Weekday / monthly cycle
  | 'data_quality'     // 9. Missingness / dups / skew
  | 'forecast'         // 10. Linear trend projection

export type InsightTone = 'positive' | 'warning' | 'info' | 'critical'

// A "fact" is the raw, locally-computed evidence. Numbers come from here.
export interface InsightFact {
  kind: InsightKind
  tone: InsightTone
  metric: string                // e.g. column name being analyzed
  // Pre-computed numeric evidence (always trusted)
  value?: number                // primary number (e.g. 0.34 for +34%)
  valueLabel?: string           // pre-formatted ("+34%", "5.2×", "$1.2M")
  secondary?: number            // supporting number
  secondaryLabel?: string
  context?: string              // short context phrase ("APAC region", "Sep 14")
  // For navigation / filter pre-application
  targetTab: DashboardTab
  filterCol?: string
  filterVal?: string
  // Default fallback copy (used when Gemini is unavailable)
  fallbackHeadline: string
  fallbackEvidence: string
  emoji: string
}

// Final card delivered to the UI. After Gemini humanization.
export interface Insight extends InsightFact {
  id: string
  headline: string              // possibly Gemini-improved
  evidence: string              // possibly Gemini-improved
  pinned?: boolean
  dismissed?: boolean
}

export type InsightStatus = 'idle' | 'scanning' | 'humanizing' | 'ready' | 'error'
