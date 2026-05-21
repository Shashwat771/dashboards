'use client'

import { createContext, useContext, useState, useCallback, useRef, useEffect, ReactNode } from 'react'
import { 
  DataRow, 
  ColumnInfo, 
  FilterState, 
  CrossFilter, 
  CustomColumn,
  DashboardTab 
} from './dataviz-types'
import { analyzeColumns, parseFile, parseCSV, filterOutliers, getNum } from './dataviz-utils'
import { Insight, InsightStatus } from './insight-types'
import { runScanners } from './insight-scanners'

type SheetStoreStatus = 'idle' | 'live' | 'paused' | 'error'

interface DataVizState {
  // Data
  rawData: DataRow[]
  filteredData: DataRow[]
  fileName: string
  columns: ColumnInfo
  customColumns: CustomColumn[]
  
  // UI State
  isLoading: boolean
  loadingStep: string
  currentTab: DashboardTab
  
  // Filters
  filterState: FilterState
  crossFilter: CrossFilter
  outlierExcluded: boolean
  
  // Table
  tableQuery: string
  tablePage: number
  tablePageSize: number

  // Auto-Insights
  insights: Insight[]
  insightStatus: InsightStatus
  insightScanMs: number
  insightHumanized: boolean

  // Google Sheets live polling
  sheetUrl: string
  sheetIntervalMs: number
  sheetStatus: SheetStoreStatus
  sheetLastSyncedAt: Date | null
  sheetError: string | null
}

interface DataVizActions {
  // Data Loading
  loadFile: (file: File) => Promise<void>
  resetApp: () => void
  
  // Tab Navigation
  setCurrentTab: (tab: DashboardTab) => void
  
  // Filtering
  setFilter: (col: string, val: string | undefined) => void
  applyCrossFilter: (col: string, val: string) => void
  clearFilters: () => void
  removeFilter: (col: string) => void
  toggleOutliers: (excluded: boolean) => void
  
  // Table
  setTableQuery: (query: string) => void
  setTablePage: (page: number) => void
  
  // Custom Columns
  addCustomColumn: (name: string, formula: string) => void

  // Auto-Insights
  runAutoScan: () => Promise<void>
  togglePinInsight: (id: string) => void
  dismissInsight: (id: string) => void

  // Google Sheets live polling
  connectSheet: (url: string, intervalMs: number) => void
  pauseSheet: () => void
  resumeSheet: () => void
  disconnectSheet: () => void
  loadDataFromSheet: (rows: DataRow[], fileName: string) => void

  // Computed
  getWorkingData: () => DataRow[]
}

const initialState: DataVizState = {
  rawData: [],
  filteredData: [],
  fileName: '',
  columns: { num: [], cat: [], dt: [], all: [] },
  customColumns: [],
  isLoading: false,
  loadingStep: '',
  currentTab: 'summary',
  filterState: {},
  crossFilter: { active: false, col: null, val: null },
  outlierExcluded: false,
  tableQuery: '',
  tablePage: 0,
  tablePageSize: 20,
  insights: [],
  insightStatus: 'idle',
  insightScanMs: 0,
  insightHumanized: false,
  sheetUrl: '',
  sheetIntervalMs: 0,
  sheetStatus: 'idle',
  sheetLastSyncedAt: null,
  sheetError: null,
}

const DataVizContext = createContext<(DataVizState & DataVizActions) | null>(null)

export function DataVizProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DataVizState>(initialState)
  const stateRef = useRef(state)
  stateRef.current = state
  
  // Sleep helper
  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
  
  // Set loading step
  const setStep = (step: string) => setState(prev => ({ ...prev, loadingStep: step }))

  // ────────────────── Auto-Insights ──────────────────
  const scanAndHumanize = useCallback(async (data: DataRow[], columns: ColumnInfo) => {
    const t0 = performance.now()
    let facts
    try {
      facts = runScanners(data, columns)
    } catch {
      setState(prev => ({ ...prev, insightStatus: 'error', insightScanMs: performance.now() - t0 }))
      return
    }

    if (!facts.length) {
      setState(prev => ({
        ...prev,
        insights: [],
        insightStatus: 'ready',
        insightScanMs: performance.now() - t0,
        insightHumanized: false,
      }))
      return
    }

    // Show raw facts immediately as a baseline so the UI feels instant.
    const baseline: Insight[] = facts.map((f, i) => ({
      ...f,
      id: `${f.kind}-${i}-${Date.now()}`,
      headline: f.fallbackHeadline,
      evidence: f.fallbackEvidence,
    }))
    setState(prev => ({
      ...prev,
      insights: baseline,
      insightStatus: 'humanizing',
      insightScanMs: performance.now() - t0,
      insightHumanized: false,
    }))

    // Resolve API key on the client too (lets users paste their own in the existing AI panel flow if they wish)
    const userKey = (typeof localStorage !== 'undefined' && localStorage.getItem('GEMINI_API_KEY')) || undefined

    try {
      const res = await fetch('/api/auto-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ facts, apiKey: userKey }),
      })
      const json = await res.json()
      const humanized = Boolean(json?.humanized)
      if (json?.items && Array.isArray(json.items)) {
        setState(prev => {
          const updated = prev.insights.map((ins, i) => {
            const m = json.items.find((it: { i: number }) => it?.i === i) ?? json.items[i]
            return m
              ? { ...ins, headline: String(m.headline || ins.headline), evidence: String(m.evidence || ins.evidence) }
              : ins
          })
          return { ...prev, insights: updated, insightStatus: 'ready', insightScanMs: performance.now() - t0, insightHumanized: humanized }
        })
      } else {
        setState(prev => ({ ...prev, insightStatus: 'ready', insightScanMs: performance.now() - t0, insightHumanized: humanized }))
      }
    } catch {
      // Network / API failure → keep baseline copy; do not lose insights.
      setState(prev => ({ ...prev, insightStatus: 'ready', insightScanMs: performance.now() - t0, insightHumanized: false }))
    }
  }, [])

  // Public action — re-scan on demand
  const runAutoScan = useCallback(async () => {
    setState(prev => ({ ...prev, insightStatus: 'scanning' }))
    await new Promise(r => setTimeout(r, 0))
    const { rawData, columns } = stateRef.current
    if (!rawData.length) {
      setState(prev => ({ ...prev, insightStatus: 'idle' }))
      return
    }
    await scanAndHumanize(rawData, columns)
  }, [scanAndHumanize])

  const togglePinInsight = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      insights: prev.insights.map(i => i.id === id ? { ...i, pinned: !i.pinned } : i),
    }))
  }, [])

  const dismissInsight = useCallback((id: string) => {
    setState(prev => ({
      ...prev,
      insights: prev.insights.map(i => i.id === id ? { ...i, dismissed: true } : i),
    }))
  }, [])

  
  // Load file
  const loadFile = useCallback(async (file: File) => {
    // Check file size (50MB limit)
    const sizeMB = file.size / (1024 * 1024)
    if (sizeMB > 50) {
      throw new Error(`File size (${sizeMB.toFixed(1)} MB) exceeds the 50 MB limit.`)
    }
    
    setState(prev => ({ ...prev, isLoading: true, loadingStep: 'Reading file...' }))
    
    try {
      await sleep(150)
      setStep('Parsing file...')
      
      const data = await parseFile(file)
      
      if (!data || !data.length) {
        throw new Error('No data found in file.')
      }
      
      await sleep(300)
      setStep('Profiling columns...')
      
      const columns = analyzeColumns(data)
      
      await sleep(400)
      setStep('Finding insights…')
      await sleep(150)
      setStep('Building 9 dashboards...')
      
      setState(prev => ({
        ...prev,
        rawData: data,
        filteredData: [...data],
        fileName: file.name,
        columns,
        isLoading: false,
        loadingStep: '',
        currentTab: 'summary',
        filterState: {},
        crossFilter: { active: false, col: null, val: null },
        outlierExcluded: false,
        customColumns: [],
        tableQuery: '',
        tablePage: 0,
        insights: [],
        insightStatus: 'scanning',
        insightScanMs: 0,
      }))

      // Kick off auto-insights scan in background (non-blocking)
      void scanAndHumanize(data, columns)
    } catch (error) {
      setState(prev => ({ ...prev, isLoading: false, loadingStep: '' }))
      throw error
    }
  }, [])
  
  // Reset app
  const resetApp = useCallback(() => {
    setState(initialState)
  }, [])
  
  // Set current tab
  const setCurrentTab = useCallback((tab: DashboardTab) => {
    setState(prev => ({ ...prev, currentTab: tab }))
  }, [])
  
  // Apply filters
  const applyFilters = useCallback((newFilterState: FilterState, rawData: DataRow[]) => {
    return rawData.filter(row => 
      Object.entries(newFilterState).every(([col, val]) => 
        !val || val === '__all__' || String(row[col]) === String(val)
      )
    )
  }, [])
  
  // Set filter
  const setFilter = useCallback((col: string, val: string | undefined) => {
    setState(prev => {
      const newFilterState = { ...prev.filterState }
      if (val && val !== '__all__') {
        newFilterState[col] = val
      } else {
        delete newFilterState[col]
      }
      const filteredData = applyFilters(newFilterState, prev.rawData)
      return { ...prev, filterState: newFilterState, filteredData }
    })
  }, [applyFilters])
  
  // Apply cross filter
  const applyCrossFilter = useCallback((col: string, val: string) => {
    setState(prev => {
      // Toggle off if same filter
      if (prev.crossFilter.active && prev.crossFilter.col === col && prev.crossFilter.val === val) {
        const newFilterState = { ...prev.filterState }
        delete newFilterState[col]
        const filteredData = applyFilters(newFilterState, prev.rawData)
        return {
          ...prev,
          crossFilter: { active: false, col: null, val: null },
          filterState: newFilterState,
          filteredData,
        }
      }
      
      // Apply new cross filter
      const newFilterState = { ...prev.filterState, [col]: val }
      const filteredData = applyFilters(newFilterState, prev.rawData)
      return {
        ...prev,
        crossFilter: { active: true, col, val },
        filterState: newFilterState,
        filteredData,
      }
    })
  }, [applyFilters])
  
  // Clear all filters
  const clearFilters = useCallback(() => {
    setState(prev => ({
      ...prev,
      filterState: {},
      crossFilter: { active: false, col: null, val: null },
      filteredData: [...prev.rawData],
    }))
  }, [])
  
  // Remove specific filter
  const removeFilter = useCallback((col: string) => {
    setState(prev => {
      const newFilterState = { ...prev.filterState }
      delete newFilterState[col]
      const newCrossFilter = prev.crossFilter.col === col 
        ? { active: false, col: null, val: null } 
        : prev.crossFilter
      const filteredData = applyFilters(newFilterState, prev.rawData)
      return {
        ...prev,
        filterState: newFilterState,
        crossFilter: newCrossFilter,
        filteredData,
      }
    })
  }, [applyFilters])
  
  // Toggle outliers
  const toggleOutliers = useCallback((excluded: boolean) => {
    setState(prev => ({ ...prev, outlierExcluded: excluded }))
  }, [])
  
  // Table state
  const setTableQuery = useCallback((query: string) => {
    setState(prev => ({ ...prev, tableQuery: query, tablePage: 0 }))
  }, [])
  
  const setTablePage = useCallback((page: number) => {
    setState(prev => ({ ...prev, tablePage: page }))
  }, [])
  
  // Add custom column
  const addCustomColumn = useCallback((name: string, formula: string) => {
    setState(prev => {
      const newCustomColumns = [...prev.customColumns, { name, formula }]
      
      // Apply formula to data
      const applyFormula = (data: DataRow[]): DataRow[] => {
        return data.map(row => {
          try {
            let expr = formula
            prev.columns.num.forEach(col => {
              const regex = new RegExp(`\\b${col.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g')
              expr = expr.replace(regex, String(parseFloat(String(row[col])) || 0))
            })
            // eslint-disable-next-line no-eval
            const result = eval(expr)
            return { ...row, [name]: isFinite(result) ? result : null }
          } catch {
            return { ...row, [name]: null }
          }
        })
      }
      
      const newRawData = applyFormula(prev.rawData)
      const newFilteredData = applyFormula(prev.filteredData)
      const newColumns = {
        ...prev.columns,
        num: [...prev.columns.num, name],
        all: [...prev.columns.all, name],
      }
      
      return {
        ...prev,
        customColumns: newCustomColumns,
        rawData: newRawData,
        filteredData: newFilteredData,
        columns: newColumns,
      }
    })
  }, [])
  
  // Get working data (with outliers filtered if enabled)
  const getWorkingData = useCallback((): DataRow[] => {
    let data = state.filteredData
    if (state.outlierExcluded && state.columns.num.length > 0) {
      const nc = getNum(state.columns, 0)
      data = filterOutliers(data, nc)
    }
    return data
  }, [state.filteredData, state.outlierExcluded, state.columns])

  // ────────────────── Google Sheets live polling ──────────────────

  // Update store state with parsed rows from a Sheet fetch.
  const loadDataFromSheet = useCallback((rows: DataRow[], fileName: string) => {
    if (!rows || !rows.length) return
    const columns = analyzeColumns(rows)
    setState(prev => ({
      ...prev,
      rawData: rows,
      filteredData: prev.filterState && Object.keys(prev.filterState).length
        ? rows.filter(row =>
            Object.entries(prev.filterState).every(([col, val]) =>
              !val || val === '__all__' || String(row[col]) === String(val),
            ),
          )
        : [...rows],
      fileName,
      columns,
      // Keep current tab on refresh; init to 'summary' on first load.
      currentTab: prev.rawData.length === 0 ? 'summary' : prev.currentTab,
      sheetLastSyncedAt: new Date(),
    }))
  }, [])

  const connectSheet = useCallback((url: string, intervalMs: number) => {
    setState(prev => ({
      ...prev,
      sheetUrl: url,
      sheetIntervalMs: intervalMs,
      sheetStatus: 'live',
      sheetError: null,
    }))
  }, [])

  const pauseSheet = useCallback(() => {
    setState(prev =>
      prev.sheetStatus === 'live' || prev.sheetStatus === 'error'
        ? { ...prev, sheetStatus: 'paused', sheetError: null }
        : prev,
    )
  }, [])

  const resumeSheet = useCallback(() => {
    setState(prev =>
      prev.sheetUrl ? { ...prev, sheetStatus: 'live', sheetError: null } : prev,
    )
  }, [])

  const disconnectSheet = useCallback(() => {
    setState(prev => ({
      ...prev,
      sheetUrl: '',
      sheetIntervalMs: 0,
      sheetStatus: 'idle',
      sheetLastSyncedAt: null,
      sheetError: null,
    }))
  }, [])

  // Polling driver — owns the interval. Survives Landing → Dashboard
  // transitions because it lives at the provider level.
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  useEffect(() => {
    // Always clear any prior interval before deciding next action.
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    if (!state.sheetUrl || state.sheetStatus !== 'live' || state.sheetIntervalMs <= 0) {
      return
    }

    const sheetId = state.sheetUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/)?.[1] ?? null
    if (!sheetId) {
      setState(prev => ({
        ...prev,
        sheetStatus: 'error',
        sheetError:
          'Sheet not accessible. Make sure it is set to Anyone with link can view in Google Sheets and try again.',
      }))
      return
    }
    const csvUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&sheet=0`
    const displayName = `Google Sheet (${sheetId.slice(0, 6)}…)`

    let cancelled = false

    const fetchOnce = async () => {
      try {
        const res = await fetch(csvUrl, { cache: 'no-store' })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const text = await res.text()
        if (cancelled) return
        // Reuse the existing parseCSV helper by wrapping the text in a File.
        const csvFile = new File([text], `${sheetId}.csv`, { type: 'text/csv' })
        const rows = await parseCSV(csvFile)
        if (cancelled) return
        if (!rows || !rows.length) throw new Error('Empty sheet')
        loadDataFromSheet(rows, displayName)
      } catch {
        if (cancelled) return
        setState(prev => ({
          ...prev,
          sheetStatus: 'error',
          sheetError:
            'Sheet not accessible. Make sure it is set to Anyone with link can view in Google Sheets and try again.',
        }))
      }
    }

    // First fetch immediately on mount.
    void fetchOnce()
    // Then repeat on the interval.
    intervalRef.current = setInterval(fetchOnce, state.sheetIntervalMs)

    return () => {
      cancelled = true
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [state.sheetUrl, state.sheetIntervalMs, state.sheetStatus, loadDataFromSheet])
  
  const value = {
    ...state,
    loadFile,
    resetApp,
    setCurrentTab,
    setFilter,
    applyCrossFilter,
    clearFilters,
    removeFilter,
    toggleOutliers,
    setTableQuery,
    setTablePage,
    addCustomColumn,
    runAutoScan,
    togglePinInsight,
    dismissInsight,
    connectSheet,
    pauseSheet,
    resumeSheet,
    disconnectSheet,
    loadDataFromSheet,
    getWorkingData,
  }
  
  return (
    <DataVizContext.Provider value={value}>
      {children}
    </DataVizContext.Provider>
  )
}

export function useDataViz() {
  const context = useContext(DataVizContext)
  if (!context) {
    throw new Error('useDataViz must be used within a DataVizProvider')
  }
  return context
}
