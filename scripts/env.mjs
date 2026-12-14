import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))

export function loadEnv() {
  const file = path.join(root, '.env')
  if (existsSync(file)) process.loadEnvFile(file)
  const url = process.env.TURSO_DATABASE_URL
  if (url?.startsWith('file:./')) {
    process.env.TURSO_DATABASE_URL = `file:${path.join(root, url.slice('file:./'.length))}`
  }
}
