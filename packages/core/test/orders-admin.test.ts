import { describe, expect, it } from 'vitest'
import { adminForToken, createAdmin, hashPassword, login, verifyPassword } from '../src/auth.ts'
import { num } from '../src/db.ts'
import { changeOrderStatus, getOrder, listOrders, ordersSharingReference, saveHostNote } from '../src/orders-admin.ts'
import { createOrder, getOrderByToken, submitPayment } from '../src/orders.ts'
import { deleteProduct, updateProduct } from '../src/products.ts'
import { LIMITS } from '../src/ratelimit.ts'
import { paymentSchema, productSchema } from '../src/validation.ts'
import { move } from './helpers-admin.ts'
import { addProduct, orderInput, placed, secondConnection, stockOf, testDb } from './helpers.ts'

const count = async (db: Awaited<ReturnType<typeof testDb>>['db'], table: string) =>
  num((await db.execute(`SELECT count(*) AS total FROM ${table}`)).rows[0]?.total)
const reference = (value: string) => paymentSchema.parse({ kind: 'reference', value })

describe('payment and status', () => {
  it('goes through not found, resubmission and confirmation', async () => {
    const { db } = await testDb()
    const order = await placed(db, await addProduct(db))
    await submitPayment(db, order.token, reference('1234567890123'))
    expect(await submitPayment(db, order.token, reference('1234567890123'))).toEqual({ status: 'checking' })
    expect(await count(db, 'payment_submissions')).toBe(1)
    await expect(submitPayment(db, order.token, reference('9994567890123'))).rejects.toMatchObject({ code: 'not_waiting' })
    await move(db, order.id, 'payment_not_found', 'No payment with that number')
    expect((await getOrder(db, order.id))!).toMatchObject({ status: 'payment_not_found', reason: 'No payment with that number' })
    await submitPayment(db, order.token, paymentSchema.parse({ kind: 'gcash', value: '+639171234567' }))
    await move(db, order.id, 'confirmed')
    const final = (await getOrder(db, order.id))!
    expect(final.submissions.map((entry) => [entry.value, entry.result])).toEqual([
      ['1234567890123', 'not_found'],
      ['09171234567', 'confirmed'],
    ])
    expect(final.confirmedAt).not.toBeNull()
  })

  it('refuses skipped steps and stale screens', async () => {
    const { db } = await testDb()
    const order = await placed(db, await addProduct(db))
    await expect(move(db, order.id, 'completed')).rejects.toMatchObject({ code: 'bad_status' })
    await submitPayment(db, order.token, reference('1234567890123'))
    await expect(changeOrderStatus(db, order.id, { to: 'confirmed', version: order.version }, 'host')).rejects.toMatchObject({
      code: 'order_changed',
    })
  })

  it('returns stock once, even when cancel is clicked many times', async () => {
    const { db, url } = await testDb()
    const other = secondConnection(url)
    const honey = await addProduct(db)
    const tea = await addProduct(db, { name: 'Tea', stock: 4, price: '50' })
    const { token } = await createOrder(db, orderInput([{ productId: honey, qty: 3 }, { productId: tea, qty: 2 }], 40150))
    const order = (await getOrderByToken(db, token))!
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, index) =>
        changeOrderStatus(index % 2 ? db : other, order.id, { to: 'cancelled', version: order.version, reason: 'Changed mind' }, 'host'),
      ),
    )
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect([await stockOf(db, honey), await stockOf(db, tea)]).toEqual([10, 4])
    await expect(submitPayment(db, token, reference('1234567890123'))).rejects.toMatchObject({ code: 'not_waiting' })
  })

  it('cancels safely after a product was deleted', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db)
    const order = await placed(db, honey)
    await deleteProduct(db, honey)
    await move(db, order.id, 'cancelled', 'No longer sold')
    expect((await getOrder(db, order.id))!.status).toBe('cancelled')
  })

  it('finds orders and flags a reused reference', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db)
    const first = await placed(db, honey, 1, 10050, { name: 'Ana 100%' })
    const second = await placed(db, honey, 1, 10050, { mobile: '09998887777' })
    await submitPayment(db, first.token, reference('1234567890123'))
    await submitPayment(db, second.token, reference('1234 5678 90123'))
    expect((await ordersSharingReference(db, first.id)).map((order) => order.code)).toEqual([second.code])
    const codes = async (search: string) => (await listOrders(db, { status: 'all', search })).orders.map((order) => order.code)
    expect(await codes(first.code.toLowerCase())).toEqual([first.code])
    expect(await codes('100%')).toEqual([first.code])
    expect(await codes('+63 999 888 7777')).toEqual([second.code])
    expect(await codes('1234 5678')).toHaveLength(2)
    expect(await codes("' OR 1=1 --")).toEqual([])
  })
})

describe('editing stock while orders arrive', () => {
  it('does not overwrite a sale', async () => {
    const { db } = await testDb()
    const honey = await addProduct(db)
    await placed(db, honey, 4)
    const edit = (stock: number, stockWas: number) =>
      updateProduct(db, honey, productSchema.parse({ name: 'Honey', summary: 'New line', description: '', price: '100.50', unit: 'jar', stock, stockWas }))
    await edit(10, 10)
    expect(await stockOf(db, honey)).toBe(6)
    await expect(edit(20, 10)).rejects.toMatchObject({ code: 'stock_changed', data: { stock: 6 } })
    await edit(20, 6)
    expect(await stockOf(db, honey)).toBe(20)
  })
})

describe('host sign-in', () => {
  it('stores a salted hash', async () => {
    const [first, second] = await Promise.all([hashPassword('correct horse'), hashPassword('correct horse')])
    expect(first).not.toBe(second)
    expect(first).not.toContain('correct horse')
    expect(await verifyPassword('correct horse', first)).toBe(true)
    expect(await verifyPassword('wrong horse', first)).toBe(false)
  })

  it('signs in, expires, resets and limits guesses', async () => {
    const { db } = await testDb()
    await createAdmin(db, { username: 'Host', password: 'a long password' })
    await expect(createAdmin(db, { username: 'host', password: 'a long password' })).rejects.toMatchObject({ code: 'exists' })
    await expect(createAdmin(db, { username: 'two', password: 'short' })).rejects.toThrow()
    const session = await login(db, { username: 'host', password: 'a long password' }, '1.1.1.1')
    expect(await adminForToken(db, session.token)).toMatchObject({ username: 'host' })
    expect(await adminForToken(db, session.token, session.expiresAt + 1)).toBeNull()
    expect(await adminForToken(db, 'made-up')).toBeNull()
    await createAdmin(db, { username: 'host', password: 'another password' }, { reset: true })
    expect(await adminForToken(db, session.token)).toBeNull()
    for (let attempt = 0; attempt < LIMITS.loginAddress.max; attempt++) {
      await expect(login(db, { username: 'host', password: 'nope' }, '2.2.2.2')).rejects.toMatchObject({ code: 'wrong_login' })
    }
    await expect(login(db, { username: 'host', password: 'another password' }, '2.2.2.2')).rejects.toMatchObject({ code: 'too_many' })
    expect(await count(db, 'rate_limits')).toBeGreaterThan(0)
    expect(JSON.stringify((await db.execute('SELECT key FROM rate_limits')).rows)).not.toContain('2.2.2.2')
  })
})

it('keeps a private note and refuses a stale one', async () => {
  const { db } = await testDb()
  const order = await placed(db, await addProduct(db))
  await saveHostNote(db, order.id, { version: 1, note: 'Call first' })
  await expect(saveHostNote(db, order.id, { version: 1, note: 'Old screen' })).rejects.toMatchObject({ code: 'order_changed' })
  expect((await getOrder(db, order.id))!.hostNote).toBe('Call first')
})
