import type { Db } from '../src/db.ts'
import { changeOrderStatus, getOrder } from '../src/orders-admin.ts'
import { submitPayment } from '../src/orders.ts'
import { paymentSchema } from '../src/validation.ts'
import { placed } from './helpers.ts'

export async function move(db: Db, id: string, to: Parameters<typeof changeOrderStatus>[2]['to'], reason = '') {
  const order = (await getOrder(db, id))!
  await changeOrderStatus(db, id, { to, version: order.version, reason }, 'host')
}

export async function completed(db: Db, productId: string, qty = 1, extra: object = {}, now?: number, total = 10050 * qty) {
  const order = await placed(db, productId, qty, total, extra, now)
  await submitPayment(db, order.token, paymentSchema.parse({ kind: 'gcash', value: '09171234567' }))
  await move(db, order.id, 'confirmed')
  await move(db, order.id, 'preparing')
  await move(db, order.id, 'completed')
  return (await getOrder(db, order.id))!
}
