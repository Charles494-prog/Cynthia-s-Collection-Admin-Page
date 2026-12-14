import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach } from 'vitest'
import { connect, migrate, num, type Db } from '../src/db.ts'
import { createOrder, getOrderByToken } from '../src/orders.ts'
import { createProduct } from '../src/products.ts'
import { orderSchema, productSchema } from '../src/validation.ts'

const cleanups: (() => void)[] = []
afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()))

export async function testDb(): Promise<{ db: Db; url: string }> {
  const folder = mkdtempSync(path.join(tmpdir(), 'store-test-'))
  const url = `file:${path.join(folder, 'test.db')}`
  const db = connect(url)
  await db.execute('PRAGMA journal_mode = WAL')
  await migrate(db)
  cleanups.push(() => {
    db.close()
    rmSync(folder, { recursive: true, force: true })
  })
  return { db, url }
}

export function secondConnection(url: string): Db {
  const db = connect(url)
  cleanups.push(() => db.close())
  return db
}

export async function addProduct(db: Db, values: { name?: string; price?: string; stock?: number } = {}) {
  return createProduct(
    db,
    productSchema.parse({
      name: values.name ?? 'Honey',
      summary: '',
      description: '',
      price: values.price ?? '100.50',
      unit: 'jar',
      stock: values.stock ?? 10,
    }),
  )
}

export function orderInput(lines: { productId: string; qty: number }[], expectedTotalCentavos: number, extra: object = {}) {
  return orderSchema.parse({
    idempotencyKey: randomUUID(),
    lines,
    expectedTotalCentavos,
    name: 'Sample Buyer',
    mobile: '0917 123 4567',
    method: 'delivery',
    address: '1 Sample Street, Sample City',
    ...extra,
  })
}

export async function stockOf(db: Db, id: string): Promise<number> {
  return num((await db.execute('SELECT stock FROM products WHERE id = ?', [id])).rows[0]?.stock)
}

export async function placed(db: Db, productId: string, qty = 1, total = 10050 * qty, extra: object = {}, now?: number) {
  const { token } = await createOrder(db, orderInput([{ productId, qty }], total, extra), now)
  return (await getOrderByToken(db, token))!
}
