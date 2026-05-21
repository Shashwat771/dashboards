// Structured types returned by /api/ai-report — drives the Dark Luxury report page.

export type ReportTone = "EXECUTIVE" | "ANALYST" | "SIMPLE";

export interface ReportInput {
  title: string;
  datasetName: string;
  primaryMetric: string;
  currency: string;
  tone: ReportTone;
  userGoal: string;
  dateRange: string;
}

export interface CoverStatPill {
  label: string;
  value: string;
}

export interface NumericStat {
  column: string;
  total: string;
  average: string;
  median: string;
  min: string;
  max: string;
  p25: string;
  p75: string;
  p90: string;
  stdDev: string;
  cv: string;
  skew: "left-skewed" | "right-skewed" | "symmetric";
  outlierCount: number;
  outlierMeaning: string;
}

export interface SegmentRow {
  rank: number;
  segment: string;
  total: string;
  average: string;
  count: number;
  share: string; // e.g. "23.4%"
  shareNumeric: number; // 0..100
  badge: "LEADER" | "STRONG" | "AVERAGE" | "WEAK" | "CRITICAL";
}

export interface SegmentBlock {
  column: string;
  rows: SegmentRow[];
  gapAnalysis: string;
  punchingAbove: string;
  volumeTraps: string;
}

export interface CorrelationCell {
  a: string;
  b: string;
  r: number;
}

export interface RiskItem {
  level: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  title: string;
  description: string;
  estimatedImpact: string;
}

export interface OpportunityItem {
  title: string;
  upside: string;
  action: string;
  effort: "LOW" | "MEDIUM" | "HIGH";
  confidence: "LOW" | "MEDIUM" | "HIGH";
  priorityScore: number;
}

export interface ScenarioCard {
  label: "Conservative" | "Realistic" | "Aggressive";
  before: string;
  after: string;
  changePct: string;
  description: string;
}

export interface RecommendationCard {
  number: number;
  title: string;
  priority: "P0" | "P1" | "P2";
  what: string;
  why: string;
  how: string[];
  expectedImpact: string;
  timeframe: "Immediate" | "30 days" | "90 days" | "6 months";
  riskIfIgnored: string;
}

export interface AiIntelligenceReport {
  // Section 1
  executiveSummary: string;
  headlineKpis: CoverStatPill[];
  // Section 2
  fingerprint: {
    totalRecords: number;
    totalColumns: number;
    columnTypes: { numeric: string[]; categorical: string[]; date: string[] };
    missingValues: string;
    dateRange: string;
    derivedMetrics: string;
    confidenceScore: number;
    confidenceReasoning: string;
  };
  // Section 3
  numericStats: NumericStat[];
  // Section 4
  trend: {
    applicable: boolean;
    momGrowth: { period: string; value: string; pct: string }[];
    trajectory: "accelerating" | "decelerating" | "flat" | "volatile" | "n/a";
    peak: { period: string; value: string };
    trough: { period: string; value: string };
    seasonality: string;
    projection: string;
    inflectionPoints: string;
  };
  // Section 5
  segments: SegmentBlock[];
  // Section 6
  pareto: {
    summary: string;
    headline: string; // "Top 2 of 8 regions = 71% of revenue"
    riskScore: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
    diversification: string;
    benchmark: string;
  };
  // Section 7
  correlation: {
    columns: string[];
    matrix: CorrelationCell[];
    insights: { pair: string; r: number; meaning: string }[];
    topPredictor: string;
    surprises: string;
  };
  // Section 8
  risks: RiskItem[];
  // Section 9
  opportunities: OpportunityItem[];
  // Section 10
  benchmarking: {
    topVsBottom: string;
    bestVsWorstMonth: string;
    aboveBelowAverage: string;
    scenarios: ScenarioCard[];
  };
  // Section 11
  recommendations: RecommendationCard[];
  // Section 12
  conclusion: {
    executiveConclusion: string;
    plan30: { item: string; owner: string }[];
    plan60: string[];
    plan90: string[];
    northStar: { metric: string; reasoning: string };
    confidenceRating: number;
    additionalDataNeeded: string;
  };
}
