import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { connect, withTables } from '../src/db.ts'

it('an empty database gets its tables once, even when both websites open together', async () => {
  const folder = mkdtempSync(path.join(tmpdir(), 'tables-'))
  const url = `file:${path.join(folder, 'new.db')}`
  const sites = [withTables(connect(url)), withTables(connect(url))]
  try {
    const counts = await Promise.all(sites.map((site) => site.execute('SELECT COUNT(*) AS total FROM products')))
    expect(counts.map((count) => Number(count.rows[0]?.total))).toEqual([0, 0])
    await sites[0]!.execute("INSERT INTO schema_migrations (id, name, applied_at) VALUES (999, 'kept', 1)")
    const again = withTables(connect(url))
    expect((await again.execute("SELECT name FROM schema_migrations WHERE id = 999")).rows.length).toBe(1)
    again.close()
  } finally {
    sites.forEach((site) => site.close())
    rmSync(folder, { recursive: true, force: true })
  }
})
