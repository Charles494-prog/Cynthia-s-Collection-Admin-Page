import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'
import { num } from '../src/db.ts'
import { createOrder, getOrderByToken, submitPayment } from '../src/orders.ts'
import { setProductHidden, updateProduct } from '../src/products.ts'
import { LIMITS, takeLimit } from '../src/ratelimit.ts'
import { paymentSchema, productSchema } from '../src/validation.ts'
import { addProduct, orderInput, placed, secondConnection, stockOf, testDb } from './helpers.ts'

const count = async (db: Awaited<ReturnType<typeof testDb>>['db'], table: string) =>
  num((await db.execute(`SELECT count(*) AS total FROM ${table}`)).rows[0]?.total)
const reference = (value: string) => paymentSchema.parse({ kind: 'reference', value })

describe('placing an order', () => {
  it('uses database prices, takes stock and keeps a snapshot', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db)
    await db.execute('UPDATE settings SET delivery_fee_centavos = 5000 WHERE id = 1')
    const order = await placed(db, honey, 3, 35150)
    expect(order).toMatchObject({ subtotalCentavos: 30150, deliveryFeeCentavos: 5000, totalCentavos: 35150, status: 'awaiting_payment' })
    expect(await stockOf(db, honey)).toBe(7)
    await updateProduct(db, honey, productSchema.parse({ name: 'Renamed', summary: '', description: '', price: '999', unit: 'box', stock: 7, stockWas: 7 }))
    expect((await getOrderByToken(db, order.token))!.items[0]).toMatchObject({ name: 'Honey', unit: 'jar', priceCentavos: 10050 })
  })

  it('refuses a tampered total and changes nothing', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db)
    await expect(createOrder(db, orderInput([{ productId: honey, qty: 2 }], 2))).rejects.toMatchObject({
      code: 'price_changed',
      data: { totalCentavos: 20100 },
    })
    expect(await stockOf(db, honey)).toBe(10)
    expect(await count(db, 'orders')).toBe(0)
  })

  it('refuses hidden, missing and short stock products, and undoes the whole order', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db)
    const tea = await addProduct(db, { name: 'Tea', stock: 1 })
    await expect(
      createOrder(db, orderInput([{ productId: honey, qty: 1 }, { productId: tea, qty: 2 }], 30150)),
    ).rejects.toMatchObject({ code: 'cart_changed' })
    expect(await stockOf(db, honey)).toBe(10)
    await setProductHidden(db, honey, true)
    await expect(createOrder(db, orderInput([{ productId: honey, qty: 1 }], 10050))).rejects.toMatchObject({ code: 'cart_changed' })
    await expect(createOrder(db, orderInput([{ productId: randomUUID(), qty: 1 }], 0))).rejects.toMatchObject({ code: 'cart_changed' })
  })

  it('counts repeated lines of one product together', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db, { stock: 3 })
    await expect(
      createOrder(db, orderInput([{ productId: honey, qty: 2 }, { productId: honey, qty: 2 }], 40200)),
    ).rejects.toMatchObject({ code: 'cart_changed' })
  })

  it('never oversells when many people order at once', async () => {
    const { db, url } = await testDb()
    const other = secondConnection(url)
    const honey = await addProduct(db, { stock: 5 })
    const results = await Promise.allSettled(
      Array.from({ length: 24 }, (_, index) =>
        createOrder(index % 2 ? db : other, orderInput([{ productId: honey, qty: 1 }], 10050)),
      ),
    )
    const failed = results.filter((result) => result.status === 'rejected')
    expect(results.length - failed.length).toBe(5)
    expect(failed.every((result) => result.reason.code === 'cart_changed')).toBe(true)
    expect(await stockOf(db, honey)).toBe(0)
    expect(await count(db, 'orders')).toBe(5)
  })

  it('never oversells when separate websites order at once', async () => {
    const { db, url } = await testDb()
    const honey = await addProduct(db, { stock: 7 })
    const script = fileURLToPath(new URL('./race-worker.ts', import.meta.url))
    const run = promisify(execFile)
    const outputs = await Promise.all(Array.from({ length: 4 }, () => run(process.execPath, [script, url, honey, '6'])))
    const results = outputs.flatMap((output) => JSON.parse(output.stdout) as string[])
    expect(results.filter((result) => result === 'placed')).toHaveLength(7)
    expect(results.filter((result) => result === 'cart_changed')).toHaveLength(17)
    expect(await stockOf(db, honey)).toBe(0)
  })

  it('makes one order from simultaneous double clicks', async () => {
    const { db, url } = await testDb()
    const other = secondConnection(url)
    const honey = await addProduct(db)
    const input = orderInput([{ productId: honey, qty: 2 }], 20100)
    const results = await Promise.all(Array.from({ length: 10 }, (_, index) => createOrder(index % 2 ? db : other, input)))
    expect(new Set(results.map((result) => result.token)).size).toBe(1)
    expect(results.filter((result) => !result.replayed)).toHaveLength(1)
    expect(await stockOf(db, honey)).toBe(8)
    await expect(createOrder(db, { ...input, name: 'Someone Else' })).rejects.toMatchObject({ code: 'already_placed' })
  })

  it('refuses pickup when it is off', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db)
    await expect(createOrder(db, orderInput([{ productId: honey, qty: 1 }], 10050, { method: 'pickup' }))).rejects.toMatchObject({
      code: 'method_unavailable',
    })
  })
})

describe('sending payment details', () => {
  it('records once, then waits for the host', async () => {
    const { db } = await testDb()
    const order = await placed(db, await addProduct(db))
    await submitPayment(db, order.token, reference('1234567890123'))
    await submitPayment(db, order.token, reference('1234567890123'))
    expect((await getOrderByToken(db, order.token))!).toMatchObject({ status: 'checking', submissions: [{ value: '1234567890123' }] })
    await expect(submitPayment(db, order.token, reference('9994567890123'))).rejects.toMatchObject({ code: 'not_waiting' })
    await expect(submitPayment(db, 'x'.repeat(43), reference('1234567890123'))).rejects.toMatchObject({ code: 'not_found' })
  })
})

it('limits repeated requests and opens again after the window', async () => {
  const { db } = await testDb()
  const limit = { ...LIMITS.order, max: 1, windowMs: 1000 }
  await takeLimit(db, limit, 'a', 0)
  await expect(takeLimit(db, limit, 'a', 500)).rejects.toMatchObject({ status: 429 })
  await takeLimit(db, limit, 'b', 500)
  await takeLimit(db, limit, 'a', 1000)
})
