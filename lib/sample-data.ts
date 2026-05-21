/* Realistic retail sample dataset — generated deterministically so every
 * "Try with sample data" click produces an identical file (great for caching
 * and for making the screenshots / demo reproducible).
 *
 * Exposes buildSampleCSV() → string, and buildSampleFile() → File
 * so it can be fed straight into the existing loadFile() pipeline without
 * touching the store or parser.
 */

type Row = Record<string, string | number>

// Simple seedable PRNG (mulberry32) — deterministic output per seed.
function rng(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = t
    r = Math.imul(r ^ (r >>> 15), r | 1)
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

const REGIONS = ['North', 'South', 'East', 'West', 'Central'] as const
const CHANNELS = ['Online', 'Retail', 'Wholesale', 'Partner'] as const
const CATEGORIES = [
  { name: 'Electronics', base: 820, spread: 380, marginPct: 0.18 },
  { name: 'Apparel',     base: 140, spread: 110, marginPct: 0.42 },
  { name: 'Home',        base: 260, spread: 180, marginPct: 0.34 },
  { name: 'Beauty',      base: 85,  spread: 70,  marginPct: 0.55 },
  { name: 'Sports',      base: 210, spread: 140, marginPct: 0.28 },
  { name: 'Grocery',     base: 45,  spread: 30,  marginPct: 0.12 },
] as const
const SEGMENTS = ['SMB', 'Enterprise', 'Consumer', 'Government'] as const
const PRODUCTS_BY_CAT: Record<string, string[]> = {
  Electronics: ['Aurora Laptop', 'Nimbus Phone', 'Echo Tablet', 'Pulse Watch', 'Orbit Earbuds'],
  Apparel:     ['Linen Shirt', 'Classic Jeans', 'Wool Coat', 'Runner Shoes', 'Canvas Bag'],
  Home:        ['Oak Table', 'Linen Sofa', 'Ceramic Lamp', 'Wool Rug', 'Steel Kettle'],
  Beauty:      ['Citrus Perfume', 'Silk Serum', 'Matte Lipstick', 'Clay Mask', 'Rose Toner'],
  Sports:      ['Trail Tent', 'Carbon Bike', 'Yoga Mat', 'Flex Dumbbells', 'Sprint Racket'],
  Grocery:     ['Cold Brew', 'Olive Oil', 'Dark Chocolate', 'Rice Pack', 'Pasta Bundle'],
}

function pad(n: number): string { return n < 10 ? '0' + n : '' + n }

// Generate 18 months of daily-ish transactions (~360 rows) — big enough for
// trends + forecast + correlations, small enough to parse in <50 ms.
export function buildSampleCSV(): string {
  const rand = rng(42)
  const rows: Row[] = []

  const start = new Date(Date.UTC(2024, 0, 8)) // Mon, Jan 8 2024
  const DAYS = 540
  let orderNo = 100000

  for (let d = 0; d < DAYS; d++) {
    const date = new Date(start.getTime() + d * 86400000)
    const y = date.getUTCFullYear()
    const m = date.getUTCMonth() // 0..11
    const dow = date.getUTCDay() // 0..6 (Sun..Sat)
    // 0-3 transactions/day, weekend-biased
    const base = dow === 0 || dow === 6 ? 2.2 : 1.3
    const txCount = Math.max(0, Math.round(base + rand() * 1.8))

    for (let t = 0; t < txCount; t++) {
      orderNo++
      const cat = CATEGORIES[Math.floor(rand() * CATEGORIES.length)]
      const products = PRODUCTS_BY_CAT[cat.name]
      const product = products[Math.floor(rand() * products.length)]
      const region = REGIONS[Math.floor(rand() * REGIONS.length)]
      const channel = CHANNELS[Math.floor(rand() * CHANNELS.length)]
      const segment = SEGMENTS[Math.floor(rand() * SEGMENTS.length)]

      // Seasonality: a gentle yearly cycle + month-of-year bump + growth trend
      const seasonal = 1 + 0.22 * Math.sin(((m + 1) / 12) * Math.PI * 2 - 0.6)
      const growth = 1 + d * 0.0006                   // ~+32% over 540 days
      const noise = 0.78 + rand() * 0.55              // 0.78..1.33

      const unitPrice = Math.max(10, Math.round((cat.base + (rand() - 0.5) * cat.spread) * 100) / 100)
      const units = Math.max(1, Math.round(1 + rand() * 6 * (cat.name === 'Grocery' ? 3 : 1)))
      const discountPct = Math.round(
        (channel === 'Wholesale' ? 8 + rand() * 12 : rand() < 0.3 ? rand() * 15 : 0) * 10,
      ) / 10
      const gross = unitPrice * units * seasonal * growth * noise
      const revenue = Math.round(gross * (1 - discountPct / 100) * 100) / 100
      const cost = Math.round(revenue * (1 - cat.marginPct) * 100) / 100
      const profit = Math.round((revenue - cost) * 100) / 100

      rows.push({
        order_id:     `ORD-${orderNo}`,
        order_date:   `${y}-${pad(m + 1)}-${pad(date.getUTCDate())}`,
        region,
        channel,
        segment,
        category:     cat.name,
        product,
        units,
        unit_price:   unitPrice,
        discount_pct: discountPct,
        revenue,
        cost,
        profit,
      })
    }
  }

  const headers = [
    'order_id', 'order_date', 'region', 'channel', 'segment',
    'category', 'product', 'units', 'unit_price', 'discount_pct',
    'revenue', 'cost', 'profit',
  ]
  const lines = [headers.join(',')]
  for (const r of rows) {
    lines.push(headers.map((h) => {
      const v = r[h]
      if (typeof v === 'string' && /[,"\n]/.test(v)) {
        return '"' + v.replace(/"/g, '""') + '"'
      }
      return String(v)
    }).join(','))
  }
  return lines.join('\n')
}

export function buildSampleFile(): File {
  const csv = buildSampleCSV()
  const blob = new Blob([csv], { type: 'text/csv' })
  return new File([blob], 'sample_retail_sales.csv', { type: 'text/csv' })
}
