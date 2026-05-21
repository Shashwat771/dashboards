// DuckDB-WASM singleton client — runs 100% in browser, handles the full dataset.

import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm'
import type { DataRow } from './dataviz-types'

let dbPromise: Promise<AsyncDuckDB> | null = null
let loadedSignature: string | null = null
let connection: AsyncDuckDBConnection | null = null
let loadingPromise: Promise<void> | null = null
let registeredFileHandle: string | null = null

const TABLE_NAME = 'data'
const QUERY_TIMEOUT_MS = 15000
const FORBIDDEN = /\b(DROP|DELETE|UPDATE|INSERT|ALTER|CREATE|TRUNCATE|ATTACH|COPY|PRAGMA|EXPORT|LOAD|INSTALL)\b/i

export interface SqlResult {
  columns: string[]
  rows: Record<string, unknown>[]
  rowCount: number
  elapsedMs: number
}

async function initDuckDB(): Promise<AsyncDuckDB> {
  if (dbPromise) return dbPromise

  dbPromise = (async () => {
    const duckdb = await import('@duckdb/duckdb-wasm')
    const bundles = duckdb.getJsDelivrBundles()
    const bundle = await duckdb.selectBundle(bundles)

    const workerUrl = URL.createObjectURL(
      new Blob([`importScripts("${bundle.mainWorker!}");`], { type: 'text/javascript' })
    )
    const worker = new Worker(workerUrl)
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING)
    const db = new duckdb.AsyncDuckDB(logger, worker)
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker)
    URL.revokeObjectURL(workerUrl)
    return db
  })()

  return dbPromise
}

async function getConnection(): Promise<AsyncDuckDBConnection> {
  if (connection) return connection
  const db = await initDuckDB()
  connection = await db.connect()
  return connection
}

// Deterministic signature for a dataset so we only reload when it changes.
// `filterSig` lets callers force a reload when filter values change but rowCount stays the same.
function datasetSignature(rows: DataRow[], columns: string[], fileName: string, filterSig = ''): string {
  return `${fileName}|${rows.length}|${columns.join(',')}|${filterSig}`
}

// Load the dataset into DuckDB as a table. Idempotent — skips work if same dataset.
// Concurrent-safe: if another load is in flight, callers share the same promise.
export async function loadDataset(
  rows: DataRow[],
  columns: string[],
  fileName: string,
  filterSig = ''
): Promise<void> {
  const sig = datasetSignature(rows, columns, fileName, filterSig)
  if (sig === loadedSignature) return

  // If a load is already running, wait for it. If it loaded the same dataset we want, we're done.
  if (loadingPromise) {
    try { await loadingPromise } catch { /* will retry below */ }
    if (sig === loadedSignature) return
  }

  loadingPromise = (async () => {
    const db = await initDuckDB()
    const conn = await getConnection()

    // Drop previous table & file buffer so column types can be re-inferred fresh.
    await conn.query(`DROP TABLE IF EXISTS "${TABLE_NAME}"`)
    if (registeredFileHandle) {
      try { await db.dropFile(registeredFileHandle) } catch { /* ignore */ }
      registeredFileHandle = null
    }

    // Register the rows as a JSON file and let DuckDB auto-infer types.
    const jsonPayload = rows.map((r) => {
      const out: Record<string, unknown> = {}
      for (const c of columns) {
        const v = r[c]
        out[c] = v === undefined ? null : v
      }
      return out
    })

    const jsonText = JSON.stringify(jsonPayload)
    const buf = new TextEncoder().encode(jsonText)
    const fileHandle = `__dataset__.json`

    await db.registerFileBuffer(fileHandle, buf)
    registeredFileHandle = fileHandle
    // read_json_auto is tolerant of mixed types per column (it infers VARCHAR for those).
    await conn.query(
      `CREATE TABLE "${TABLE_NAME}" AS SELECT * FROM read_json_auto('${fileHandle}', maximum_object_size=1000000000, format='array')`
    )

    loadedSignature = sig
  })()

  try {
    await loadingPromise
  } finally {
    loadingPromise = null
  }
}

function sanitizeSql(sql: string): string {
  const trimmed = sql.trim().replace(/;+\s*$/, '')
  if (FORBIDDEN.test(trimmed)) {
    throw new Error('Only read-only SELECT / WITH queries are allowed.')
  }
  const firstKeyword = trimmed.replace(/^\(+/, '').split(/\s+/)[0]?.toUpperCase() ?? ''
  if (firstKeyword !== 'SELECT' && firstKeyword !== 'WITH') {
    throw new Error('Query must start with SELECT or WITH.')
  }
  return trimmed
}

function arrowBatchToRows(
  result: { schema: { fields: { name: string }[] }; toArray: () => unknown[] }
): { columns: string[]; rows: Record<string, unknown>[] } {
  const columns = result.schema.fields.map((f) => f.name)
  const raw = result.toArray()
  const rows = raw.map((row) => {
    const o: Record<string, unknown> = {}
    const rec = row as Record<string, unknown>
    for (const c of columns) {
      let v = rec[c]
      if (typeof v === 'bigint') v = Number(v)
      // Arrow dates come through as Date or ms-since-epoch — stringify for display.
      if (v instanceof Date) v = v.toISOString().slice(0, 10)
      o[c] = v
    }
    return o
  })
  return { columns, rows }
}

export async function runSql(sqlRaw: string): Promise<SqlResult> {
  const sql = sanitizeSql(sqlRaw)
  const conn = await getConnection()

  const t0 = performance.now()
  const result = (await Promise.race([
    conn.query(sql),
    new Promise((_, rej) => setTimeout(() => rej(new Error(`Query exceeded ${QUERY_TIMEOUT_MS}ms timeout`)), QUERY_TIMEOUT_MS)),
  ])) as { schema: { fields: { name: string }[] }; toArray: () => unknown[] }

  const { columns, rows } = arrowBatchToRows(result)
  return { columns, rows, rowCount: rows.length, elapsedMs: performance.now() - t0 }
}

export function resetDuckDB(): void {
  loadedSignature = null
  loadingPromise = null
}
