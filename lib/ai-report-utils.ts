import { ColumnInfo, DataRow } from "./dataviz-types";
import {
  avgCol,
  detectOutliers,
  groupBy,
  maxCol,
  medianCol,
  minCol,
  pearson,
  stdCol,
  sumCol,
} from "./dataviz-utils";
import { ReportInput } from "./ai-report-types";

/** Build a deterministic, model-friendly dataset block for the mega-prompt. */
export function buildReportDataContext(
  data: DataRow[],
  cols: ColumnInfo,
  input: ReportInput,
): string {
  const rows = data.length;
  const allCols = cols.all;
  const num = cols.num;
  const cat = cols.cat;
  const dt = cols.dt;

  const numericBlock = num
    .map((c) => {
      const vals = data
        .map((r) => parseFloat(String(r[c])))
        .filter((v) => !isNaN(v))
        .sort((a, b) => a - b);
      if (!vals.length) return `  ${c}: (no numeric values)`;
      const sum = sumCol(data, c);
      const avg = avgCol(data, c);
      const med = medianCol(data, c);
      const std = stdCol(data, c);
      const p = (q: number) => vals[Math.min(vals.length - 1, Math.floor((vals.length - 1) * q))];
      const out = detectOutliers(data, c);
      return `  ${c}: total=${sum}, avg=${avg.toFixed(3)}, median=${med}, min=${minCol(
        data,
        c,
      )}, max=${maxCol(data, c)}, p25=${p(0.25)}, p75=${p(0.75)}, p90=${p(0.9)}, std=${std.toFixed(
        3,
      )}, outliers=${out.count}`;
    })
    .join("\n");

  const catBlock = cat
    .map((c) => {
      const grouped = groupBy(data, c);
      const entries = Object.entries(grouped)
        .map(([k, rs]) => {
          const ncTotal = num[0]
            ? rs.reduce((s, r) => s + (parseFloat(String(r[num[0]])) || 0), 0)
            : 0;
          return { k, count: rs.length, ncTotal };
        })
        .sort((a, b) => b.ncTotal - a.ncTotal || b.count - a.count);
      const head = entries.slice(0, 25);
      return `  ${c} [${entries.length} unique]:\n` +
        head
          .map(
            (e) =>
              `    - ${e.k}: count=${e.count}, ${num[0] || "value"}=${e.ncTotal}`,
          )
          .join("\n") +
        (entries.length > head.length ? `\n    …${entries.length - head.length} more` : "");
    })
    .join("\n");

  // Pearson r between every numeric pair (cap at 8 numerics to keep prompt small).
  const numCap = num.slice(0, 8);
  const pairs: string[] = [];
  for (let i = 0; i < numCap.length; i++) {
    for (let j = i + 1; j < numCap.length; j++) {
      const xs: number[] = [];
      const ys: number[] = [];
      for (const r of data) {
        const x = parseFloat(String(r[numCap[i]]));
        const y = parseFloat(String(r[numCap[j]]));
        if (!isNaN(x) && !isNaN(y)) {
          xs.push(x);
          ys.push(y);
        }
      }
      if (xs.length > 1) {
        pairs.push(`  r(${numCap[i]}, ${numCap[j]}) = ${pearson(xs, ys).toFixed(3)}`);
      }
    }
  }

  // Time grouping: if a date column exists, group primary metric by year-month.
  let timeBlock = "  (no date column detected)";
  if (dt.length && num.length) {
    const dc = dt[0];
    const metric = num[0];
    const buckets: Record<string, number> = {};
    for (const r of data) {
      const t = new Date(String(r[dc]));
      if (isNaN(t.getTime())) continue;
      const key = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}`;
      buckets[key] = (buckets[key] || 0) + (parseFloat(String(r[metric])) || 0);
    }
    timeBlock =
      Object.entries(buckets)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `  ${k}: ${v.toFixed(2)}`)
        .join("\n") || "  (no parsable dates)";
  }

  // Compact sample so the model can quote concrete rows.
  const sampleRows = data.slice(0, Math.min(40, data.length));

  return `===REPORT INPUT===
Report Title    : ${input.title}
Dataset Name    : ${input.datasetName}
Primary Metric  : ${input.primaryMetric}
Currency Symbol : ${input.currency}
Tone            : ${input.tone}
User Goal       : ${input.userGoal}
Date Range      : ${input.dateRange}

===DATASET FINGERPRINT===
Total rows: ${rows}
Total columns: ${allCols.length}
Numeric columns: ${num.join(", ") || "(none)"}
Categorical columns: ${cat.join(", ") || "(none)"}
Date columns: ${dt.join(", ") || "(none)"}

===NUMERIC STATISTICS===
${numericBlock || "  (none)"}

===CATEGORICAL DISTRIBUTIONS (top 25 each, ranked by primary metric)===
${catBlock || "  (none)"}

===CORRELATION PAIRS (Pearson r)===
${pairs.join("\n") || "  (insufficient numeric columns)"}

===TIME SERIES (primary metric grouped by year-month)===
${timeBlock}

===SAMPLE ROWS (first ${sampleRows.length} of ${rows})===
${JSON.stringify(sampleRows)}
===END===`;
}

/** The legendary mega-prompt — instructs Gemini to return strict JSON for the 12-section report. */
export function buildReportPrompt(context: string, input: ReportInput): string {
  return `You are a world-class Senior Data Analyst, Business Intelligence Engineer, and Report Design Expert with 20+ years of experience at McKinsey, Goldman Sachs, and Google. You will analyse the dataset below and produce a complete 12-section "Dark Luxury Intelligence" report.

${context}

══════════════════════════════════════════
TONE
══════════════════════════════════════════
Write every narrative field in ${input.tone} tone:
- EXECUTIVE: crisp, confident, decision-focused, no jargon
- ANALYST: technical, precise, statistical, evidence-heavy
- SIMPLE: plain English, explain like I'm 15

══════════════════════════════════════════
RULES (FOLLOW EXACTLY)
══════════════════════════════════════════
- Cite ACTUAL numbers from the dataset above. Do NOT invent values.
- Currency symbol "${input.currency}" must prefix every monetary value.
- Percentages: 1 decimal place ("23.4%" not "23%").
- Numbers >= 1,000: comma-separate ("1,240,000" not "1240000").
- No filler phrases ("it is important to note", "as we can see").
- Every claim ties to a specific data point.
- Mathematics in scenarios MUST be internally consistent.

══════════════════════════════════════════
OUTPUT FORMAT — STRICT JSON ONLY
══════════════════════════════════════════
Respond with a single JSON object — NO prose before or after, NO markdown fences.
The JSON MUST match this exact schema:

{
  "executiveSummary": "3-4 sentences, plain text, may use **bold** around key numbers.",
  "headlineKpis": [
    {"label": "TOTAL ${input.primaryMetric.toUpperCase()}", "value": "${input.currency}1,240,000"},
    {"label": "TOP PERFORMER", "value": "Region X"},
    {"label": "PEAK PERIOD", "value": "Mar 2024"},
    {"label": "SEGMENTS", "value": "8"}
  ],
  "fingerprint": {
    "totalRecords": <int>,
    "totalColumns": <int>,
    "columnTypes": {"numeric": [...], "categorical": [...], "date": [...]},
    "missingValues": "string description",
    "dateRange": "string",
    "derivedMetrics": "string",
    "confidenceScore": <0-100>,
    "confidenceReasoning": "string"
  },
  "numericStats": [
    {
      "column": "...",
      "total": "${input.currency}...",
      "average": "...",
      "median": "...",
      "min": "...",
      "max": "...",
      "p25": "...",
      "p75": "...",
      "p90": "...",
      "stdDev": "...",
      "cv": "...",
      "skew": "left-skewed|right-skewed|symmetric",
      "outlierCount": <int>,
      "outlierMeaning": "string"
    }
  ],
  "trend": {
    "applicable": <bool>,
    "momGrowth": [{"period": "Feb 2024", "value": "...", "pct": "+12.3%"}],
    "trajectory": "accelerating|decelerating|flat|volatile|n/a",
    "peak": {"period": "...", "value": "..."},
    "trough": {"period": "...", "value": "..."},
    "seasonality": "string",
    "projection": "string",
    "inflectionPoints": "string"
  },
  "segments": [
    {
      "column": "Region",
      "rows": [
        {"rank": 1, "segment": "North", "total": "${input.currency}...", "average": "...", "count": 30, "share": "32.4%", "shareNumeric": 32.4, "badge": "LEADER"}
      ],
      "gapAnalysis": "string",
      "punchingAbove": "string",
      "volumeTraps": "string"
    }
  ],
  "pareto": {
    "summary": "string",
    "headline": "Top 2 of 8 regions = 71% of revenue",
    "riskScore": "LOW|MEDIUM|HIGH|CRITICAL",
    "diversification": "string",
    "benchmark": "string"
  },
  "correlation": {
    "columns": ["Revenue", "Units", "Profit"],
    "matrix": [{"a": "Revenue", "b": "Units", "r": 0.92}],
    "insights": [{"pair": "Revenue × Units", "r": 0.92, "meaning": "string"}],
    "topPredictor": "string",
    "surprises": "string"
  },
  "risks": [
    {"level": "CRITICAL|HIGH|MEDIUM|LOW", "title": "string", "description": "string", "estimatedImpact": "${input.currency}..."}
  ],
  "opportunities": [
    {"title": "string", "upside": "${input.currency}...", "action": "string", "effort": "LOW|MEDIUM|HIGH", "confidence": "LOW|MEDIUM|HIGH", "priorityScore": <number>}
  ],
  "benchmarking": {
    "topVsBottom": "string",
    "bestVsWorstMonth": "string",
    "aboveBelowAverage": "string",
    "scenarios": [
      {"label": "Conservative", "before": "${input.currency}...", "after": "${input.currency}...", "changePct": "+8.4%", "description": "string"},
      {"label": "Realistic", "before": "...", "after": "...", "changePct": "+15.0%", "description": "string"},
      {"label": "Aggressive", "before": "...", "after": "...", "changePct": "+30.0%", "description": "string"}
    ]
  },
  "recommendations": [
    {
      "number": 1,
      "title": "Action title (5 words max)",
      "priority": "P0|P1|P2",
      "what": "string",
      "why": "string with cited numbers",
      "how": ["step 1", "step 2", "step 3"],
      "expectedImpact": "${input.currency}... or %",
      "timeframe": "Immediate|30 days|90 days|6 months",
      "riskIfIgnored": "string"
    }
  ],
  "conclusion": {
    "executiveConclusion": "2 sentences",
    "plan30": [{"item": "string", "owner": "string"}, ...3 total],
    "plan60": ["string", "string"],
    "plan90": ["string", "string"],
    "northStar": {"metric": "string", "reasoning": "string"},
    "confidenceRating": <0-100>,
    "additionalDataNeeded": "string"
  }
}

REQUIREMENTS:
- numericStats: include EVERY numeric column from the dataset (not just primary).
- segments: include EVERY categorical column.
- recommendations: EXACTLY 6 items, ordered by priority.
- opportunities: EXACTLY 5 items.
- risks: 4-8 items, sorted CRITICAL → LOW.
- correlation.matrix: include every pair of numeric columns.
- correlation.insights: at most 6 strongest |r| pairs.
- segments[*].rows: maximum 12 rows per categorical column (rank 1..N).
- If "trend.applicable" is false because no date column exists, leave momGrowth=[], trajectory="n/a", peak/trough with empty strings.

LENGTH BUDGET (CRITICAL — DO NOT EXCEED):
- Each narrative string <= 280 characters. Each "how" step <= 140 characters.
- "executiveSummary" <= 600 characters.
- "fingerprint.confidenceReasoning", "pareto.summary", "pareto.diversification" <= 200 characters.
- Keep the whole JSON under ~25,000 characters. Be terse, concrete, and dense — quality over verbosity.
- The JSON MUST be syntactically COMPLETE. If you are running long, shorten narratives — never truncate the structure.

Return ONLY the JSON. No markdown, no commentary.`;
}
