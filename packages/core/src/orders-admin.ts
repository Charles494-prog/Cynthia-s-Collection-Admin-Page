import { num, optional, str, type Db } from './db.ts'
import { AppError } from './errors.ts'
import { addEvent, orderDetail, toOrder, type Order, type OrderDetail } from './orders.ts'
import { canAdminMove, type OrderStatus } from './status.ts'

export async function getOrder(db: Db, id: string): Promise<OrderDetail | null> {
  return orderDetail(db, (await db.execute('SELECT * FROM orders WHERE id = ?', [id])).rows[0])
}

export type StatusChange = { to: OrderStatus; version: number; reason?: string }

const changedError = () =>
  new AppError('order_changed', 'This order changed since you opened it. Reload the page to see the latest, then decide.', 409)

export async function changeOrderStatus(
  db: Db,
  orderId: string,
  change: StatusChange,
  adminName: string,
  now = Date.now(),
): Promise<{ status: OrderStatus }> {
  return db.tx(async (tx) => {
    const row = (await tx.execute('SELECT * FROM orders WHERE id = ?', [orderId])).rows[0]
    if (!row) throw new AppError('not_found', 'This order no longer exists.', 404)
    const order = toOrder(row)
    if (order.version !== change.version) throw changedError()
    if (!canAdminMove(order.status, change.to)) {
      throw new AppError('bad_status', 'That change is not allowed from the current status. Reload the page.', 409)
    }
    const reason = change.reason ?? ''
    const updated = await tx.execute(
      `UPDATE orders SET status = ?1, reason = ?2, version = version + 1, updated_at = ?3,
         confirmed_at = CASE WHEN ?1 = 'confirmed' THEN ?3 ELSE confirmed_at END,
         stock_returned = CASE WHEN ?1 = 'cancelled' THEN 1 ELSE stock_returned END
       WHERE id = ?4 AND version = ?5`,
      [change.to, reason, now, orderId, change.version],
    )
    if (updated.rowsAffected !== 1) throw changedError()

    if (change.to === 'confirmed' || change.to === 'payment_not_found') {
      await tx.execute(
        `UPDATE payment_submissions SET result = ?, reason = ? WHERE order_id = ? AND result = 'checking'`,
        [change.to === 'confirmed' ? 'confirmed' : 'not_found', reason, orderId],
      )
    }
    if (change.to === 'cancelled' && num(row.stock_returned) === 0) {
      await tx.execute(
        `UPDATE products SET updated_at = ?1, stock = stock + (SELECT sum(qty) FROM order_items WHERE order_id = ?2 AND product_id = products.id)
         WHERE id IN (SELECT product_id FROM order_items WHERE order_id = ?2)`,
        [now, orderId],
      )
    }
    await addEvent(tx, orderId, change.to, adminName, reason, now)
    return { status: change.to }
  })
}

export async function saveHostNote(db: Db, orderId: string, input: { version: number; note: string }, now = Date.now()) {
  const result = await db.execute(
    'UPDATE orders SET host_note = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?',
    [input.note, now, orderId, input.version],
  )
  if (result.rowsAffected !== 1) throw changedError()
}

export type OrderRow = Order & {
  itemCount: number
  itemSummary: string
  payment: { kind: 'gcash' | 'reference'; value: string } | null
}

export type OrderFilter = OrderStatus | 'all'
export const PAGE_SIZE = 25

function searchClause(search: string): { sql: string; args: string[] } {
  const term = search.trim().slice(0, 80)
  if (!term) return { sql: '', args: [] }
  const escape = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`)
  const compact = term.replace(/[\s-]/g, '')
  const digits = compact.replace(/^\+?63(?=9)/, '0')
  return {
    sql: ` AND (replace(o.code, '-', '') LIKE ? ESCAPE '\\' OR o.customer_name LIKE ? ESCAPE '\\' OR o.mobile LIKE ? ESCAPE '\\'
      OR EXISTS (SELECT 1 FROM payment_submissions p WHERE p.order_id = o.id AND p.value LIKE ? ESCAPE '\\'))`,
    args: [`%${escape(compact)}%`, `%${escape(term)}%`, `%${escape(digits)}%`, `%${escape(digits)}%`],
  }
}

export async function listOrders(db: Db, options: { status: OrderFilter; search?: string; page?: number }) {
  const search = searchClause(options.search ?? '')
  const page = Math.max(1, Math.min(10000, Math.trunc(options.page ?? 1) || 1))
  const statusSql = options.status === 'all' ? '' : ' AND o.status = ?'
  const statusArgs = options.status === 'all' ? [] : [options.status]
  const [counts, rows] = await Promise.all([
    db.execute(`SELECT o.status, count(*) AS total FROM orders o WHERE 1 = 1${search.sql} GROUP BY o.status`, search.args),
    db.execute(
      `SELECT o.*, (SELECT sum(qty) FROM order_items i WHERE i.order_id = o.id) AS item_count,
         (SELECT group_concat(qty || ' x ' || name, ', ') FROM order_items i WHERE i.order_id = o.id) AS item_summary,
         (SELECT kind || ':' || value FROM payment_submissions p WHERE p.order_id = o.id ORDER BY p.created_at DESC, p.rowid DESC LIMIT 1) AS payment
       FROM orders o WHERE 1 = 1${search.sql}${statusSql}
       ORDER BY o.created_at ${options.status === 'checking' ? 'ASC' : 'DESC'}, o.id LIMIT ? OFFSET ?`,
      [...search.args, ...statusArgs, PAGE_SIZE, (page - 1) * PAGE_SIZE],
    ),
  ])
  const byStatus = Object.fromEntries(counts.rows.map((row) => [str(row.status), num(row.total)])) as Partial<Record<OrderStatus, number>>
  const all = Object.values(byStatus).reduce((sum, value) => sum + value, 0)
  const matching = options.status === 'all' ? all : (byStatus[options.status] ?? 0)
  return {
    counts: { all, ...byStatus } as Partial<Record<OrderFilter, number>>,
    page,
    pages: Math.max(1, Math.ceil(matching / PAGE_SIZE)),
    orders: rows.rows.map((row): OrderRow => {
      const payment = optional(row.payment)
      const split = payment?.indexOf(':') ?? -1
      return {
        ...toOrder(row),
        itemCount: num(row.item_count),
        itemSummary: str(row.item_summary),
        payment: payment
          ? { kind: payment.slice(0, split) as 'gcash' | 'reference', value: payment.slice(split + 1) }
          : null,
      }
    }),
  }
}

export async function countChecking(db: Db): Promise<number> {
  return num((await db.execute(`SELECT count(*) AS total FROM orders WHERE status = 'checking'`)).rows[0]?.total)
}

export async function ordersSharingReference(db: Db, orderId: string): Promise<{ id: string; code: string }[]> {
  const result = await db.execute(
    `SELECT DISTINCT o.id, o.code FROM payment_submissions mine
       JOIN payment_submissions other ON other.kind = 'reference' AND other.value = mine.value AND other.order_id <> mine.order_id
       JOIN orders o ON o.id = other.order_id
     WHERE mine.order_id = ? AND mine.kind = 'reference' LIMIT 10`,
    [orderId],
  )
  return result.rows.map((row) => ({ id: str(row.id), code: str(row.code) }))
}
