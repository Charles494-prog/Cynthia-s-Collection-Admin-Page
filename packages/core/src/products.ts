import { newId } from './crypto.ts'
import { num, optional, str, type Db, type Row } from './db.ts'
import { AppError } from './errors.ts'
import { assertImage, removeUnusedImages } from './images.ts'
import { lineTotal } from './money.ts'
import { MAX_QTY, type ProductInput } from './validation.ts'

export type Product = {
  id: string
  slug: string
  name: string
  summary: string
  description: string
  priceCentavos: number
  unit: string
  stock: number
  hidden: boolean
  isSample: boolean
  imageId: string | null
}

const COLUMNS =
  'id, slug, name, summary, description, price_centavos, unit, stock, hidden, is_sample, image_id'

function toProduct(row: Row): Product {
  return {
    id: str(row.id),
    slug: str(row.slug),
    name: str(row.name),
    summary: str(row.summary),
    description: str(row.description),
    priceCentavos: num(row.price_centavos),
    unit: str(row.unit),
    stock: num(row.stock),
    hidden: num(row.hidden) === 1,
    isSample: num(row.is_sample) === 1,
    imageId: optional(row.image_id),
  }
}

export async function listProducts(db: Db, options: { includeHidden?: boolean } = {}): Promise<Product[]> {
  const result = await db.execute(
    `SELECT ${COLUMNS} FROM products ${options.includeHidden ? '' : 'WHERE hidden = 0'} ORDER BY position, created_at`,
  )
  return result.rows.map(toProduct)
}

export async function getProductBySlug(db: Db, slug: string): Promise<Product | null> {
  const row = (await db.execute(`SELECT ${COLUMNS} FROM products WHERE slug = ? AND hidden = 0`, [slug])).rows[0]
  return row ? toProduct(row) : null
}

export async function getProduct(db: Db, id: string): Promise<Product | null> {
  const row = (await db.execute(`SELECT ${COLUMNS} FROM products WHERE id = ?`, [id])).rows[0]
  return row ? toProduct(row) : null
}

export function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return slug || 'product'
}

export async function createProduct(db: Db, input: ProductInput, options: { isSample?: boolean } = {}): Promise<string> {
  const id = newId()
  return db.tx(async (tx) => {
    await assertImage(tx, input.imageId, 'product')
    const base = slugify(input.name)
    const taken = await tx.execute('SELECT slug FROM products WHERE slug = ? OR slug LIKE ?', [base, `${base}-%`])
    const slugs = new Set(taken.rows.map((row) => str(row.slug)))
    let slug = base
    for (let next = 2; slugs.has(slug); next++) slug = `${base}-${next}`
    const now = Date.now()
    await tx.execute(
      `INSERT INTO products (${COLUMNS}, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT coalesce(max(position), 0) + 1 FROM products), ?, ?)`,
      [
        id,
        slug,
        input.name,
        input.summary,
        input.description,
        input.price,
        input.unit,
        input.stock,
        input.hidden ? 1 : 0,
        options.isSample ? 1 : 0,
        input.imageId,
        now,
        now,
      ],
    )
    return id
  })
}

export async function updateProduct(db: Db, id: string, input: ProductInput): Promise<void> {
  await db.tx(async (tx) => {
    const row = (await tx.execute('SELECT stock FROM products WHERE id = ?', [id])).rows[0]
    if (!row) throw new AppError('not_found', 'This product no longer exists.', 404)
    const current = num(row.stock)
    const stockChanged = input.stockWas === undefined || input.stock !== input.stockWas
    if (stockChanged && input.stockWas !== undefined && current !== input.stockWas) {
      throw new AppError(
        'stock_changed',
        `Stock moved from ${input.stockWas} to ${current} while you were editing, because of an order. Check the number and save again.`,
        409,
        { stock: current },
      )
    }
    await assertImage(tx, input.imageId, 'product')
    await tx.execute(
      `UPDATE products SET name = ?, summary = ?, description = ?, price_centavos = ?, unit = ?, stock = ?, hidden = ?, image_id = ?, is_sample = 0, updated_at = ? WHERE id = ?`,
      [
        input.name,
        input.summary,
        input.description,
        input.price,
        input.unit,
        stockChanged ? input.stock : current,
        input.hidden ? 1 : 0,
        input.imageId,
        Date.now(),
        id,
      ],
    )
    await removeUnusedImages(tx)
  })
}

export async function setProductHidden(db: Db, id: string, hidden: boolean): Promise<void> {
  const result = await db.execute('UPDATE products SET hidden = ?, updated_at = ? WHERE id = ?', [
    hidden ? 1 : 0,
    Date.now(),
    id,
  ])
  if (!result.rowsAffected) throw new AppError('not_found', 'This product no longer exists.', 404)
}

export async function deleteProduct(db: Db, id: string): Promise<void> {
  await db.tx(async (tx) => {
    const result = await tx.execute('DELETE FROM products WHERE id = ?', [id])
    if (!result.rowsAffected) throw new AppError('not_found', 'This product no longer exists.', 404)
    await removeUnusedImages(tx)
  })
}

export type QuoteLine = {
  productId: string
  slug: string
  name: string
  unit: string
  imageId: string | null
  priceCentavos: number
  qty: number
  available: number
  lineTotalCentavos: number
  problem: 'gone' | 'out_of_stock' | 'not_enough' | null
}

export type Quote = { lines: QuoteLine[]; subtotalCentavos: number; ok: boolean }

export function mergeLines(lines: { productId: string; qty: number }[]): { productId: string; qty: number }[] {
  const merged = new Map<string, number>()
  for (const line of lines) merged.set(line.productId, (merged.get(line.productId) ?? 0) + line.qty)
  return [...merged].map(([productId, qty]) => ({ productId, qty }))
}

export async function quoteLines(
  db: Pick<Db, 'execute'>,
  requested: { productId: string; qty: number }[],
): Promise<Quote> {
  const lines = mergeLines(requested)
  if (!lines.length) return { lines: [], subtotalCentavos: 0, ok: false }
  const found = await db.execute(
    `SELECT ${COLUMNS} FROM products WHERE id IN (${lines.map(() => '?').join(', ')})`,
    lines.map((line) => line.productId),
  )
  const products = new Map(found.rows.map((row) => [str(row.id), toProduct(row)]))
  const quoted = lines.map((line): QuoteLine => {
    const product = products.get(line.productId)
    if (!product || product.hidden) {
      return {
        productId: line.productId,
        slug: '',
        name: 'A product that is no longer sold',
        unit: '',
        imageId: null,
        priceCentavos: 0,
        qty: line.qty,
        available: 0,
        lineTotalCentavos: 0,
        problem: 'gone',
      }
    }
    const available = Math.min(product.stock, MAX_QTY)
    const problem = product.stock === 0 ? 'out_of_stock' : line.qty > available ? 'not_enough' : null
    return {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      unit: product.unit,
      imageId: product.imageId,
      priceCentavos: product.priceCentavos,
      qty: line.qty,
      available,
      lineTotalCentavos: problem === 'out_of_stock' ? 0 : lineTotal({ priceCentavos: product.priceCentavos, qty: line.qty }),
      problem,
    }
  })
  return {
    lines: quoted,
    subtotalCentavos: quoted.reduce((sum, line) => sum + line.lineTotalCentavos, 0),
    ok: quoted.every((line) => line.problem === null),
  }
}
