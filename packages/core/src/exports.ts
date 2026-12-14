import { newId } from './crypto.ts'
import { manilaDayEnd, manilaDayStart } from './dates.ts'
import { num, str, type Db, type Row } from './db.ts'
import { AppError } from './errors.ts'
import { toItem, toOrder, toSubmission, type Order, type OrderItem, type PaymentSubmission } from './orders.ts'
import { STATUS_LABELS } from './status.ts'
import { buildXlsx, date, money, number, text } from './xlsx.ts'

export const MAX_EXPORT_ORDERS = 3000
const FINISHED = `('completed', 'cancelled')`

export type DayRange = { from: string; to: string }

export type ExportBatch = {
  id: string
  fromDay: string
  toDay: string
  orderCount: number
  totalCentavos: number
  downloadedAt: number | null
  clearedAt: number | null
  clearedCount: number
  clearedCentavos: number
  keptCount: number
  createdAt: number
}

const BATCH_COLUMNS =
  'id, from_day, to_day, order_count, total_centavos, downloaded_at, cleared_at, cleared_count, cleared_centavos, kept_count, created_at'

function toBatch(row: Row): ExportBatch {
  return {
    id: str(row.id),
    fromDay: str(row.from_day),
    toDay: str(row.to_day),
    orderCount: num(row.order_count),
    totalCentavos: num(row.total_centavos),
    downloadedAt: row.downloaded_at === null ? null : num(row.downloaded_at),
    clearedAt: row.cleared_at === null ? null : num(row.cleared_at),
    clearedCount: num(row.cleared_count),
    clearedCentavos: num(row.cleared_centavos),
    keptCount: num(row.kept_count),
    createdAt: num(row.created_at),
  }
}

function bounds(range: DayRange): [number, number] {
  const start = manilaDayStart(range.from)
  const end = manilaDayEnd(range.to)
  if (start === null || end === null || start >= end) throw new AppError('bad_range', 'Choose a valid date range.')
  return [start, end]
}

export async function previewExport(db: Db, range: DayRange) {
  const result = await db.execute(
    `SELECT status, count(*) AS total, sum(total_centavos) AS amount FROM orders WHERE created_at >= ? AND created_at < ? GROUP BY status`,
    bounds(range),
  )
  const preview = { completed: 0, cancelled: 0, completedCentavos: 0, cancelledCentavos: 0, open: 0 }
  for (const row of result.rows) {
    const status = str(row.status)
    if (status === 'completed') {
      preview.completed = num(row.total)
      preview.completedCentavos = num(row.amount)
    } else if (status === 'cancelled') {
      preview.cancelled = num(row.total)
      preview.cancelledCentavos = num(row.amount)
    } else preview.open += num(row.total)
  }
  return preview
}

type ExportRow = { order: Order; items: OrderItem[]; submission: PaymentSubmission | undefined }

export function exportWorkbook(rows: ExportRow[], storeName: string): Uint8Array {
  return buildXlsx(
    [
      {
        name: 'Orders',
        columns: [
          { title: 'Order number', width: 14 },
          { title: 'Ordered (Philippine time)', width: 24 },
          { title: 'Status', width: 14 },
          { title: 'Customer', width: 24 },
          { title: 'Mobile', width: 15 },
          { title: 'Method', width: 10 },
          { title: 'Address', width: 40 },
          { title: 'Items', width: 44 },
          { title: 'Subtotal (PHP)', width: 15 },
          { title: 'Delivery fee (PHP)', width: 17 },
          { title: 'Total (PHP)', width: 14 },
          { title: 'GCash number', width: 15 },
          { title: 'Reference number', width: 20 },
          { title: 'Payment confirmed', width: 20 },
          { title: 'Last updated', width: 18 },
          { title: 'Customer note', width: 30 },
          { title: 'Private note', width: 30 },
          { title: 'Cancel reason', width: 30 },
        ],
        rows: rows.map(({ order, items, submission }) => [
          text(order.code),
          date(order.createdAt),
          text(STATUS_LABELS[order.status]),
          text(order.customerName),
          text(order.mobile),
          text(order.method === 'delivery' ? 'Delivery' : 'Pickup'),
          text(order.address),
          text(items.map((item) => `${item.qty} x ${item.name} (${item.unit})`).join(', ')),
          money(order.subtotalCentavos),
          money(order.deliveryFeeCentavos),
          money(order.totalCentavos),
          text(submission?.kind === 'gcash' ? submission.value : ''),
          text(submission?.kind === 'reference' ? submission.value : ''),
          date(order.confirmedAt),
          date(order.updatedAt),
          text(order.note),
          text(order.hostNote),
          text(order.status === 'cancelled' ? order.reason : ''),
        ]),
      },
      {
        name: 'Items',
        columns: [
          { title: 'Order number', width: 14 },
          { title: 'Ordered (Philippine time)', width: 24 },
          { title: 'Status', width: 14 },
          { title: 'Product', width: 34 },
          { title: 'Unit', width: 18 },
          { title: 'Price (PHP)', width: 13 },
          { title: 'Quantity', width: 10 },
          { title: 'Line total (PHP)', width: 16 },
        ],
        rows: rows.flatMap(({ order, items }) =>
          items.map((item) => [
            text(order.code),
            date(order.createdAt),
            text(STATUS_LABELS[order.status]),
            text(item.name),
            text(item.unit),
            money(item.priceCentavos),
            number(item.qty),
            money(item.lineTotalCentavos),
          ]),
        ),
      },
    ],
    `${storeName} orders`,
  )
}

export async function createExport(db: Db, range: DayRange, now = Date.now()): Promise<ExportBatch> {
  const [start, end] = bounds(range)
  return db.tx(async (tx) => {
    const scope = `o.created_at >= ?1 AND o.created_at < ?2 AND o.status IN ${FINISHED}`
    const found = await tx.execute(`SELECT o.* FROM orders o WHERE ${scope} ORDER BY o.created_at, o.id LIMIT ${MAX_EXPORT_ORDERS + 1}`, [start, end])
    if (!found.rows.length) {
      throw new AppError('nothing_to_export', 'There are no completed or cancelled orders in these dates, so there is nothing to export.', 409)
    }
    if (found.rows.length > MAX_EXPORT_ORDERS) {
      throw new AppError('too_many_orders', `That is more than ${MAX_EXPORT_ORDERS} orders. Choose a shorter date range and export in parts.`, 409)
    }
    const items = await tx.execute(
      `SELECT i.* FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${scope} ORDER BY i.order_id, i.position`,
      [start, end],
    )
    const submissions = await tx.execute(
      `SELECT p.* FROM payment_submissions p JOIN orders o ON o.id = p.order_id WHERE ${scope} ORDER BY p.created_at, p.rowid`,
      [start, end],
    )
    const settings = await tx.execute('SELECT store_name FROM settings WHERE id = 1')
    const itemsByOrder = new Map<string, OrderItem[]>()
    for (const row of items.rows) {
      const list = itemsByOrder.get(str(row.order_id)) ?? []
      list.push(toItem(row))
      itemsByOrder.set(str(row.order_id), list)
    }
    const submissionByOrder = new Map(submissions.rows.map((row) => [str(row.order_id), toSubmission(row)]))
    const orders = found.rows.map(toOrder)
    const file = exportWorkbook(
      orders.map((order) => ({
        order,
        items: itemsByOrder.get(order.id) ?? [],
        submission: submissionByOrder.get(order.id),
      })),
      str(settings.rows[0]?.store_name),
    )
    const id = newId()
    const total = orders.reduce((sum, order) => sum + order.totalCentavos, 0)
    await tx.execute(
      'INSERT INTO export_batches (id, from_day, to_day, order_count, total_centavos, file, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [id, range.from, range.to, orders.length, total, file, now],
    )
    await tx.execute(
      `INSERT INTO export_batch_orders (batch_id, order_id, order_version)
       SELECT ?, json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?)`,
      [id, JSON.stringify(orders.map((order) => [order.id, order.version]))],
    )
    const saved = await tx.execute(`SELECT ${BATCH_COLUMNS} FROM export_batches WHERE id = ?`, [id])
    return toBatch(saved.rows[0]!)
  })
}

export async function listExports(db: Db): Promise<ExportBatch[]> {
  const result = await db.execute(`SELECT ${BATCH_COLUMNS} FROM export_batches ORDER BY created_at DESC LIMIT 60`)
  return result.rows.map(toBatch)
}

export async function readExportFile(db: Db, id: string): Promise<{ bytes: Buffer; name: string }> {
  const row = (await db.execute('SELECT file, from_day, to_day, cleared_at FROM export_batches WHERE id = ?', [id])).rows[0]
  if (!row) throw new AppError('not_found', 'This export no longer exists.', 404)
  if (row.cleared_at !== null || row.file === null) {
    throw new AppError('already_cleared', 'This export was already cleared, so its file is no longer kept here. Use the copy you saved.', 410)
  }
  return {
    bytes: Buffer.from(row.file as ArrayBuffer),
    name: `orders-${str(row.from_day)}-to-${str(row.to_day)}-${id.slice(0, 4)}.xlsx`,
  }
}

export async function markDownloaded(db: Db, id: string, now = Date.now()): Promise<void> {
  await db.execute('UPDATE export_batches SET downloaded_at = coalesce(downloaded_at, ?) WHERE id = ?', [now, id])
}

export async function discardExport(db: Db, id: string): Promise<void> {
  await db.tx(async (tx) => {
    const removed = await tx.execute('DELETE FROM export_batches WHERE id = ? AND cleared_at IS NULL', [id])
    if (removed.rowsAffected) await tx.execute('DELETE FROM export_batch_orders WHERE batch_id = ?', [id])
  })
}

export async function clearExport(
  db: Db,
  id: string,
  now = Date.now(),
): Promise<{ batch: ExportBatch; alreadyCleared: boolean; changedCodes: string[] }> {
  return db.tx(async (tx) => {
    const read = async () =>
      (await tx.execute(`SELECT ${BATCH_COLUMNS} FROM export_batches WHERE id = ?`, [id])).rows[0]
    const row = await read()
    if (!row) throw new AppError('not_found', 'This export no longer exists.', 404)
    const batch = toBatch(row)
    if (batch.clearedAt !== null) return { batch, alreadyCleared: true, changedCodes: [] }
    if (batch.downloadedAt === null) {
      throw new AppError('not_downloaded', 'Download the Excel file first. Nothing was deleted.', 409)
    }
    const recorded = await tx.execute(
      `SELECT o.id, o.code, o.total_centavos, (o.version = b.order_version AND o.status IN ${FINISHED}) AS unchanged
       FROM export_batch_orders b JOIN orders o ON o.id = b.order_id WHERE b.batch_id = ?`,
      [id],
    )
    const unchanged = recorded.rows.filter((order) => num(order.unchanged) === 1)
    const changedCodes = recorded.rows.filter((order) => num(order.unchanged) !== 1).map((order) => str(order.code))
    const ids = JSON.stringify(unchanged.map((order) => str(order.id)))
    const inBatch = 'IN (SELECT value FROM json_each(?))'
    await tx.execute(
      `INSERT OR IGNORE INTO archived_orders (token_hash, archived_at) SELECT token_hash, ? FROM orders WHERE id ${inBatch}`,
      [now, ids],
    )
    for (const table of ['order_items', 'payment_submissions', 'order_events']) {
      await tx.execute(`DELETE FROM ${table} WHERE order_id ${inBatch}`, [ids])
    }
    const deleted = await tx.execute(`DELETE FROM orders WHERE id ${inBatch}`, [ids])
    if (deleted.rowsAffected !== unchanged.length) throw new Error('Export clear did not match its orders')
    await tx.execute(
      'UPDATE export_batches SET cleared_at = ?, cleared_count = ?, cleared_centavos = ?, kept_count = ?, file = NULL WHERE id = ?',
      [now, unchanged.length, unchanged.reduce((sum, order) => sum + num(order.total_centavos), 0), changedCodes.length, id],
    )
    await tx.execute('DELETE FROM export_batch_orders WHERE batch_id = ?', [id])
    return { batch: toBatch((await read())!), alreadyCleared: false, changedCodes }
  })
}
