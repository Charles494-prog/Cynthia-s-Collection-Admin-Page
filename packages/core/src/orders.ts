import { newId, newOrderCode, newToken, sha256 } from './crypto.ts'
import { num, str, type Db, type Row, type Runner } from './db.ts'
import { AppError } from './errors.ts'
import { orderTotal } from './money.ts'
import { quoteLines, mergeLines } from './products.ts'
import { canCustomerSubmitPayment, type OrderStatus } from './status.ts'
import type { OrderInput, PaymentInput } from './validation.ts'

export type OrderItem = {
  productId: string
  name: string
  unit: string
  priceCentavos: number
  qty: number
  lineTotalCentavos: number
}

export type PaymentSubmission = {
  id: string
  kind: 'gcash' | 'reference'
  value: string
  result: 'checking' | 'confirmed' | 'not_found'
  reason: string
  createdAt: number
}

export type OrderEvent = { status: OrderStatus; actor: string; note: string; createdAt: number }

export type Order = {
  id: string
  code: string
  token: string
  status: OrderStatus
  version: number
  customerName: string
  mobile: string
  method: 'delivery' | 'pickup'
  address: string
  note: string
  hostNote: string
  reason: string
  subtotalCentavos: number
  deliveryFeeCentavos: number
  totalCentavos: number
  confirmedAt: number | null
  createdAt: number
  updatedAt: number
}

export type OrderDetail = Order & {
  items: OrderItem[]
  submissions: PaymentSubmission[]
  events: OrderEvent[]
}

export function toOrder(row: Row): Order {
  return {
    id: str(row.id),
    code: str(row.code),
    token: str(row.token),
    status: str(row.status) as OrderStatus,
    version: num(row.version),
    customerName: str(row.customer_name),
    mobile: str(row.mobile),
    method: str(row.method) as Order['method'],
    address: str(row.address),
    note: str(row.note),
    hostNote: str(row.host_note),
    reason: str(row.reason),
    subtotalCentavos: num(row.subtotal_centavos),
    deliveryFeeCentavos: num(row.delivery_fee_centavos),
    totalCentavos: num(row.total_centavos),
    confirmedAt: row.confirmed_at === null ? null : num(row.confirmed_at),
    createdAt: num(row.created_at),
    updatedAt: num(row.updated_at),
  }
}

export function toItem(row: Row): OrderItem {
  return {
    productId: str(row.product_id),
    name: str(row.name),
    unit: str(row.unit),
    priceCentavos: num(row.price_centavos),
    qty: num(row.qty),
    lineTotalCentavos: num(row.line_total_centavos),
  }
}

export function toSubmission(row: Row): PaymentSubmission {
  return {
    id: str(row.id),
    kind: str(row.kind) as PaymentSubmission['kind'],
    value: str(row.value),
    result: str(row.result) as PaymentSubmission['result'],
    reason: str(row.reason),
    createdAt: num(row.created_at),
  }
}

export async function addEvent(tx: Runner, orderId: string, status: OrderStatus, actor: string, note: string, now: number) {
  await tx.execute('INSERT INTO order_events (order_id, status, actor, note, created_at) VALUES (?, ?, ?, ?, ?)', [
    orderId,
    status,
    actor,
    note,
    now,
  ])
}

export async function createOrder(
  db: Db,
  input: OrderInput,
  now = Date.now(),
): Promise<{ token: string; code: string; totalCentavos: number; replayed: boolean }> {
  const lines = mergeLines(input.lines)
  const { idempotencyKey, ...content } = input
  const requestHash = sha256(JSON.stringify({ ...content, lines: [...lines].sort((a, b) => a.productId.localeCompare(b.productId)) }))

  return db.tx(async (tx) => {
    const earlier = (
      await tx.execute('SELECT token, code, total_centavos, request_hash FROM orders WHERE idempotency_key = ?', [
        idempotencyKey,
      ])
    ).rows[0]
    if (earlier) {
      if (str(earlier.request_hash) !== requestHash) {
        throw new AppError('already_placed', 'This order was already placed. Open it to see its details.', 409, {
          token: str(earlier.token),
        })
      }
      return {
        token: str(earlier.token),
        code: str(earlier.code),
        totalCentavos: num(earlier.total_centavos),
        replayed: true,
      }
    }

    const settings = (
      await tx.execute('SELECT delivery_enabled, delivery_fee_centavos, pickup_enabled FROM settings WHERE id = 1')
    ).rows[0]
    const allowed = input.method === 'delivery' ? settings?.delivery_enabled : settings?.pickup_enabled
    if (num(allowed) !== 1) {
      throw new AppError('method_unavailable', `Sorry, ${input.method} is not available right now. Choose the other option.`, 409)
    }

    const quote = await quoteLines(tx, lines)
    if (!quote.ok) {
      throw new AppError('cart_changed', 'Some products in your cart changed. Check your cart and try again.', 409, { quote })
    }
    const deliveryFee = input.method === 'delivery' ? num(settings?.delivery_fee_centavos) : 0
    const total = orderTotal(quote.lines, deliveryFee)
    if (total !== input.expectedTotalCentavos) {
      throw new AppError('price_changed', 'The total has changed since you opened this page. Check the new total, then place your order again.', 409, {
        quote,
        totalCentavos: total,
        deliveryFeeCentavos: deliveryFee,
      })
    }

    for (const line of quote.lines) {
      const taken = await tx.execute(
        'UPDATE products SET stock = stock - ?1, updated_at = ?3 WHERE id = ?2 AND hidden = 0 AND stock >= ?1',
        [line.qty, line.productId, now],
      )
      if (taken.rowsAffected !== 1) {
        throw new AppError('cart_changed', 'Some products in your cart just sold out. Check your cart and try again.', 409)
      }
    }

    const id = newId()
    const token = newToken()
    let code = newOrderCode()
    while ((await tx.execute('SELECT 1 FROM orders WHERE code = ?', [code])).rows.length) code = newOrderCode()
    await tx.execute(
      `INSERT INTO orders (id, code, token, token_hash, idempotency_key, request_hash, status, customer_name, mobile, method, address, note,
         subtotal_centavos, delivery_fee_centavos, total_centavos, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'awaiting_payment', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        code,
        token,
        sha256(token),
        idempotencyKey,
        requestHash,
        input.name,
        input.mobile,
        input.method,
        input.address,
        input.note,
        quote.subtotalCentavos,
        deliveryFee,
        total,
        now,
        now,
      ],
    )
    for (const [position, line] of quote.lines.entries()) {
      await tx.execute(
        `INSERT INTO order_items (order_id, position, product_id, name, unit, price_centavos, qty, line_total_centavos) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, position, line.productId, line.name, line.unit, line.priceCentavos, line.qty, line.lineTotalCentavos],
      )
    }
    await addEvent(tx, id, 'awaiting_payment', 'customer', 'Order placed', now)
    return { token, code, totalCentavos: total, replayed: false }
  })
}

export async function orderDetail(db: Db, row: Row | undefined): Promise<OrderDetail | null> {
  if (!row) return null
  const order = toOrder(row)
  const [items, submissions, events] = await Promise.all([
    db.execute('SELECT * FROM order_items WHERE order_id = ? ORDER BY position', [order.id]),
    db.execute('SELECT * FROM payment_submissions WHERE order_id = ? ORDER BY created_at, rowid', [order.id]),
    db.execute('SELECT * FROM order_events WHERE order_id = ? ORDER BY id', [order.id]),
  ])
  return {
    ...order,
    items: items.rows.map(toItem),
    submissions: submissions.rows.map(toSubmission),
    events: events.rows.map((event) => ({
      status: str(event.status) as OrderStatus,
      actor: str(event.actor),
      note: str(event.note),
      createdAt: num(event.created_at),
    })),
  }
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/

export async function getOrderByToken(db: Db, token: string): Promise<OrderDetail | null> {
  if (!TOKEN.test(token)) return null
  return orderDetail(db, (await db.execute('SELECT * FROM orders WHERE token = ?', [token])).rows[0])
}

export async function isArchivedToken(db: Db, token: string): Promise<boolean> {
  if (!TOKEN.test(token)) return false
  return (await db.execute('SELECT 1 FROM archived_orders WHERE token_hash = ?', [sha256(token)])).rows.length > 0
}

export async function submitPayment(db: Db, token: string, input: PaymentInput, now = Date.now()): Promise<{ status: OrderStatus }> {
  if (!TOKEN.test(token)) throw new AppError('not_found', 'We could not find that order.', 404)
  return db.tx(async (tx) => {
    const row = (await tx.execute('SELECT * FROM orders WHERE token = ?', [token])).rows[0]
    if (!row) throw new AppError('not_found', 'We could not find that order.', 404)
    const order = toOrder(row)
    if (!canCustomerSubmitPayment(order.status)) {
      const latest = (
        await tx.execute('SELECT kind, value FROM payment_submissions WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1', [
          order.id,
        ])
      ).rows[0]
      if (order.status === 'checking' && latest && str(latest.kind) === input.kind && str(latest.value) === input.value) {
        return { status: order.status }
      }
      throw new AppError(
        'not_waiting',
        order.status === 'cancelled'
          ? 'This order was cancelled, so it cannot take a payment. Message us if you already paid.'
          : 'We already have your payment details. Reload the page to see the latest status.',
        409,
      )
    }
    await tx.execute('INSERT INTO payment_submissions (id, order_id, kind, value, created_at) VALUES (?, ?, ?, ?, ?)', [
      newId(),
      order.id,
      input.kind,
      input.value,
      now,
    ])
    await tx.execute(`UPDATE orders SET status = 'checking', reason = '', version = version + 1, updated_at = ? WHERE id = ?`, [
      now,
      order.id,
    ])
    await addEvent(tx, order.id, 'checking', 'customer', input.kind === 'gcash' ? 'Sent a GCash number' : 'Sent a reference number', now)
    return { status: 'checking' }
  })
}
