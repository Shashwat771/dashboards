// Tri-language string table for the Explain-on-Hover tooltip.
// Pure object lookup — sub-millisecond, zero network calls.

export type TipLang = 'english' | 'hindi' | 'hinglish'

export interface TipStrings {
  rank: string
  share: string
  vsAvg: string
  vsMedian: string
  vsNext: string
  trend: string
  outlier: string
  cumulative: string
  gapFromTop: string
  delta: string
  rolling: string
  zscore: string
  streak: string
  topBadge: string
  largest: string
  smallest: string
  rowSum: string
  colSum: string
  intensity: string
  quadrant: string
  residual: string
  strongest: string
  weakest: string
  ofTotal: string
  consecutive: string
  inc: string
  dec: string
}

const en: TipStrings = {
  rank: 'Rank',
  share: 'Share',
  vsAvg: 'vs Avg',
  vsMedian: 'vs Median',
  vsNext: 'vs Next',
  trend: 'Trend',
  outlier: 'Outlier',
  cumulative: 'Cumulative',
  gapFromTop: 'From #1',
  delta: 'Δ',
  rolling: 'Rolling',
  zscore: 'Z-score',
  streak: 'Streak',
  topBadge: 'TOP',
  largest: 'Largest slice',
  smallest: 'Smallest slice',
  rowSum: 'Row total',
  colSum: 'Col total',
  intensity: 'Intensity',
  quadrant: 'Quadrant',
  residual: 'Residual',
  strongest: 'Strongest',
  weakest: 'Weakest',
  ofTotal: 'of total',
  consecutive: 'consecutive',
  inc: 'increases',
  dec: 'decreases',
}

const hi: TipStrings = {
  rank: 'रैंक',
  share: 'हिस्सा',
  vsAvg: 'औसत से',
  vsMedian: 'मध्य से',
  vsNext: 'अगले से',
  trend: 'रुझान',
  outlier: 'असामान्य',
  cumulative: 'संचयी',
  gapFromTop: '#1 से दूरी',
  delta: 'Δ',
  rolling: 'रोलिंग औसत',
  zscore: 'Z-स्कोर',
  streak: 'सिलसिला',
  topBadge: 'शीर्ष',
  largest: 'सबसे बड़ा',
  smallest: 'सबसे छोटा',
  rowSum: 'पंक्ति योग',
  colSum: 'स्तंभ योग',
  intensity: 'तीव्रता',
  quadrant: 'चतुर्थांश',
  residual: 'अवशेष',
  strongest: 'सबसे मज़बूत',
  weakest: 'सबसे कमज़ोर',
  ofTotal: 'कुल का',
  consecutive: 'लगातार',
  inc: 'वृद्धियाँ',
  dec: 'गिरावटें',
}

const hg: TipStrings = {
  rank: 'Rank',
  share: 'Hissa',
  vsAvg: 'Avg se',
  vsMedian: 'Median se',
  vsNext: 'Next se',
  trend: 'Trend',
  outlier: 'Outlier',
  cumulative: 'Cumulative',
  gapFromTop: '#1 se gap',
  delta: 'Δ',
  rolling: 'Rolling avg',
  zscore: 'Z-score',
  streak: 'Streak',
  topBadge: 'TOP',
  largest: 'Sabse bada',
  smallest: 'Sabse chhota',
  rowSum: 'Row total',
  colSum: 'Col total',
  intensity: 'Intensity',
  quadrant: 'Quadrant',
  residual: 'Residual',
  strongest: 'Sabse strong',
  weakest: 'Sabse weak',
  ofTotal: 'total ka',
  consecutive: 'consecutive',
  inc: 'increases',
  dec: 'decreases',
}

const TABLE: Record<TipLang, TipStrings> = { english: en, hindi: hi, hinglish: hg }

export const TIP_LANG_KEY = 'dv_tooltip_lang'

export function getTipLang(): TipLang {
  if (typeof window === 'undefined') return 'english'
  try {
    const v = window.localStorage.getItem(TIP_LANG_KEY)
    if (v === 'hindi' || v === 'hinglish' || v === 'english') return v
  } catch {
    /* ignore */
  }
  return 'english'
}

export function setTipLang(lang: TipLang): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(TIP_LANG_KEY, lang)
    // Notify listeners on the same tab (storage event only fires cross-tab)
    window.dispatchEvent(new CustomEvent('dv-tooltip-lang', { detail: lang }))
  } catch {
    /* ignore */
  }
}

export function tipStrings(lang: TipLang = 'english'): TipStrings {
  return TABLE[lang] || en
}
