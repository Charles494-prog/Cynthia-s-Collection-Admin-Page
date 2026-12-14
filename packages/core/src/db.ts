import { createClient, type Client, type InArgs, type ResultSet, type Transaction } from '@libsql/client'
import { MIGRATIONS } from './migrations.ts'

export type Row = Record<string, unknown>
export type Runner = { execute(sql: string, args?: InArgs): Promise<ResultSet> }

export type Db = Runner & {
  tx<T>(work: (tx: Runner) => Promise<T>): Promise<T>
  close(): void
}

const RETRY_WINDOW_MS = 8000

function isBusy(error: unknown): boolean {
  const code = (error as { code?: unknown })?.code
  return typeof code === 'string' && (code.startsWith('SQLITE_BUSY') || code === 'SQLITE_LOCKED')
}

async function retryBusy<T>(work: () => Promise<T>): Promise<T> {
  const stopAt = Date.now() + RETRY_WINDOW_MS
  for (let attempt = 0; ; attempt++) {
    try {
      return await work()
    } catch (error) {
      if (!isBusy(error) || Date.now() > stopAt) throw error
      const wait = Math.min(120, 5 * 2 ** Math.min(attempt, 5)) * (0.5 + Math.random())
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }
}

const localQueues = new Map<string, Promise<unknown>>()

function inTurn<T>(url: string, work: () => Promise<T>): Promise<T> {
  if (!url.startsWith('file:')) return work()
  const result = (localQueues.get(url) ?? Promise.resolve()).then(work)
  localQueues.set(
    url,
    result.catch(() => undefined),
  )
  return result
}

export function connect(url: string, authToken?: string): Db {
  const client: Client = createClient({ url, authToken, timeout: 5000 })
  return {
    execute: (sql, args = []) => {
      const run = () => retryBusy(() => client.execute({ sql, args }))
      return /^\s*(select|pragma)\b/i.test(sql) ? run() : inTurn(url, run)
    },
    tx: (work) =>
      inTurn(url, () =>
        retryBusy(async () => {
          const transaction: Transaction = await client.transaction('write')
          try {
            const result = await work({ execute: (sql, args = []) => transaction.execute({ sql, args }) })
            await transaction.commit()
            return result
          } finally {
            transaction.close()
          }
        }),
      ),
    close: () => client.close(),
  }
}

async function hasTables(db: Db): Promise<boolean> {
  const found = await db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'")
  if (!found.rows.length) return false
  const latest = await db.execute('SELECT COUNT(*) AS total FROM schema_migrations')
  return num(latest.rows[0]?.total) >= MIGRATIONS.length
}

export function withTables(db: Db): Db {
  let ready: Promise<void> | undefined
  const prepare = () => {
    ready ??= (async () => {
      if (!(await hasTables(db))) await migrate(db)
    })().catch((error) => {
      ready = undefined
      throw error
    })
    return ready
  }
  return {
    execute: async (sql, args) => {
      await prepare()
      return db.execute(sql, args)
    },
    tx: async (work) => {
      await prepare()
      return db.tx(work)
    },
    close: () => db.close(),
  }
}

const shared = globalThis as unknown as { storeDb?: Db }

export function getDb(): Db {
  if (shared.storeDb) return shared.storeDb
  const url = process.env.TURSO_DATABASE_URL
  if (!url) throw new Error('TURSO_DATABASE_URL is not set. Run "npm run setup" first, or see README.md.')
  shared.storeDb = withTables(connect(url.trim(), process.env.TURSO_AUTH_TOKEN?.trim() || undefined))
  return shared.storeDb
}

export async function migrate(db: Db): Promise<string[]> {
  await db.execute(
    'CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at INTEGER NOT NULL)',
  )
  const applied: string[] = []
  for (const migration of MIGRATIONS) {
    const ran = await db.tx(async (tx) => {
      const seen = await tx.execute('SELECT 1 FROM schema_migrations WHERE id = ?', [migration.id])
      if (seen.rows.length) return false
      for (const statement of migration.statements) await tx.execute(statement)
      await tx.execute('INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)', [
        migration.id,
        migration.name,
        Date.now(),
      ])
      return true
    })
    if (ran) applied.push(migration.name)
  }
  return applied
}

export function num(value: unknown): number {
  return Number(value ?? 0)
}

export function str(value: unknown): string {
  return value === null || value === undefined ? '' : String(value)
}

export function optional(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value)
}
