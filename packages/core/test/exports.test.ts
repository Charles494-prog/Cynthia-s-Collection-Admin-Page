import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { num } from '../src/db.ts'
import { clearExport, createExport, discardExport, listExports, markDownloaded, previewExport, readExportFile } from '../src/exports.ts'
import { getOrder, saveHostNote } from '../src/orders-admin.ts'
import { getOrderByToken, isArchivedToken } from '../src/orders.ts'
import { neutralize } from '../src/xlsx.ts'
import { completed, move } from './helpers-admin.ts'
import { addProduct, placed, stockOf, testDb } from './helpers.ts'

const DAY = Date.UTC(2026, 0, 10, 4)
const range = { from: '2026-01-10', to: '2026-01-10' }
type TestDb = Awaited<ReturnType<typeof testDb>>['db']
const rows = async (db: TestDb, table: string) => num((await db.execute(`SELECT count(*) AS n FROM ${table}`)).rows[0]?.n)

async function setup() {
  const { db } = await testDb()
  const honey = await addProduct(db, { stock: 50 })
  const done = await completed(db, honey, 2, { name: '=HYPERLINK("http://x")', note: 'a < b & c' }, DAY)
  const cancelled = await placed(db, honey, 1, 10050, {}, DAY)
  await move(db, cancelled.id, 'cancelled', 'Not available')
  const open = await placed(db, honey, 1, 10050, {}, DAY)
  const otherDay = await completed(db, honey, 1, {}, DAY + 86_400_000)
  return { db, honey, done, cancelled, open, otherDay }
}

describe('export and clear', () => {
  it('counts only finished orders in the dates', async () => {
    const { db } = await setup()
    expect(await previewExport(db, range)).toEqual({ completed: 1, cancelled: 1, completedCentavos: 20100, cancelledCentavos: 10050, open: 1 })
    expect(await createExport(db, range)).toMatchObject({ orderCount: 2, totalCentavos: 30150, downloadedAt: null })
  })

  it('refuses when nothing is eligible', async () => {
    const { db } = await testDb()
    await placed(db, await addProduct(db), 1, 10050, {}, DAY)
    await expect(createExport(db, range)).rejects.toMatchObject({ code: 'nothing_to_export' })
    expect(await rows(db, 'export_batches')).toBe(0)
  })

  it('writes text, real numbers and harmless formulas', async () => {
    const { db } = await setup()
    const batch = await createExport(db, range)
    const files = unzipSync((await readExportFile(db, batch.id)).bytes)
    const orders = strFromU8(files['xl/worksheets/sheet1.xml']!)
    expect(orders).toContain('t="inlineStr"><is><t xml:space="preserve">09171234567</t>')
    expect(orders).toContain("'=HYPERLINK(&quot;http://x&quot;)")
    expect(orders).toContain('a &lt; b &amp; c')
    expect(orders).toContain('<v>201.00</v>')
    expect(orders).not.toContain('<f>')
    expect(strFromU8(files['xl/worksheets/sheet2.xml']!)).toContain('<v>100.50</v>')
  })

  it('deletes nothing before the file is downloaded', async () => {
    const { db } = await setup()
    const batch = await createExport(db, range)
    await expect(clearExport(db, batch.id)).rejects.toMatchObject({ code: 'not_downloaded' })
    expect(await rows(db, 'orders')).toBe(4)
  })

  it('deletes exactly the recorded orders and leaves stock alone', async () => {
    const { db, honey, done, cancelled, open, otherDay } = await setup()
    const batch = await createExport(db, range)
    const late = await completed(db, honey, 1, {}, DAY)
    const stock = await stockOf(db, honey)
    const first = await readExportFile(db, batch.id)
    const second = await readExportFile(db, batch.id)
    expect(first.bytes.equals(second.bytes)).toBe(true)
    await markDownloaded(db, batch.id)
    const result = await clearExport(db, batch.id)
    expect(result).toMatchObject({ alreadyCleared: false, changedCodes: [], batch: { clearedCount: 2, clearedCentavos: 30150 } })
    for (const gone of [done, cancelled]) {
      expect(await getOrderByToken(db, gone.token)).toBeNull()
      expect(await isArchivedToken(db, gone.token)).toBe(true)
      for (const table of ['order_items', 'payment_submissions', 'order_events']) {
        expect((await db.execute(`SELECT 1 FROM ${table} WHERE order_id = ?`, [gone.id])).rows).toHaveLength(0)
      }
    }
    for (const kept of [open, otherDay, late]) expect(await getOrder(db, kept.id)).not.toBeNull()
    expect(await stockOf(db, honey)).toBe(stock)
    expect(await rows(db, 'export_batch_orders')).toBe(0)
    await expect(readExportFile(db, batch.id)).rejects.toMatchObject({ code: 'already_cleared' })
  })

  it('is harmless when cleared twice, even at the same time', async () => {
    const { db } = await setup()
    const batch = await createExport(db, range)
    await markDownloaded(db, batch.id)
    const results = await Promise.all([clearExport(db, batch.id), clearExport(db, batch.id), clearExport(db, batch.id)])
    expect(results.filter((result) => !result.alreadyCleared)).toHaveLength(1)
    expect(await rows(db, 'orders')).toBe(2)
    expect((await listExports(db))[0]).toMatchObject({ clearedCount: 2 })
  })

  it('keeps an order that changed after the export', async () => {
    const { db, done } = await setup()
    const batch = await createExport(db, range)
    await markDownloaded(db, batch.id)
    await saveHostNote(db, done.id, { version: done.version, note: 'Refund discussed' })
    const result = await clearExport(db, batch.id)
    expect(result).toMatchObject({ changedCodes: [done.code], batch: { clearedCount: 1, keptCount: 1 } })
    expect((await getOrder(db, done.id))!.items).toHaveLength(1)
  })

  it('can discard an export without touching orders', async () => {
    const { db } = await setup()
    const batch = await createExport(db, range)
    await discardExport(db, batch.id)
    expect(await rows(db, 'orders')).toBe(4)
    expect(await rows(db, 'export_batch_orders')).toBe(0)
  })
})

describe('spreadsheet text', () => {
  it.each(['=1+1', '+63917', '-2', '@SUM(A1)', '\t=1', '  =cmd'])('makes %j harmless', (value) =>
    expect(neutralize(value)).toBe(`'${value}`),
  )
  it('leaves normal text alone', () => expect(neutralize('09171234567')).toBe('09171234567'))
})
