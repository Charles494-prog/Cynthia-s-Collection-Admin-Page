import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { connect } from '../packages/core/src/db.ts'
import { loadEnv } from './env.mjs'

export function openDatabase(confirmWord: string | null) {
  loadEnv()
  const url = process.env.TURSO_DATABASE_URL
  if (!url) {
    console.error('TURSO_DATABASE_URL is missing. Copy .env.example to .env first, or run: npm run setup')
    process.exit(1)
  }
  const local = url.startsWith('file:')
  if (local) mkdirSync(path.dirname(url.slice('file:'.length)), { recursive: true })
  if (!local && confirmWord && !process.argv.includes(confirmWord)) {
    console.error(`This would change the live database at ${new URL(url).host}.`)
    console.error(`If that is what you want, run it again with: -- ${confirmWord}`)
    process.exit(1)
  }
  return { db: connect(url, process.env.TURSO_AUTH_TOKEN || undefined), local, url }
}

export async function enableWal(database: ReturnType<typeof openDatabase>) {
  if (database.local) await database.db.execute('PRAGMA journal_mode = WAL')
}
