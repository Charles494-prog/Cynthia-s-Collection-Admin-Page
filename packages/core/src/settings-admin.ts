import type { z } from 'zod'
import { num, str, type Db } from './db.ts'
import { assertImage, removeUnusedImages } from './images.ts'
import type {
  deliverySettingsSchema,
  linksSettingsSchema,
  paymentSettingsSchema,
  storageSettingsSchema,
  storeSettingsSchema,
} from './validation.ts'

export async function saveStoreSettings(db: Db, value: z.output<typeof storeSettingsSchema>) {
  await db.execute(
    `UPDATE settings SET store_name = ?, hero_title = ?, hero_text = ?, story_title = ?, story_text = ?, updated_at = ? WHERE id = 1`,
    [value.storeName, value.heroTitle, value.heroText, value.storyTitle, value.storyText, Date.now()],
  )
}

export async function savePaymentSettings(db: Db, value: z.output<typeof paymentSettingsSchema>) {
  await db.tx(async (tx) => {
    await assertImage(tx, value.imageId, 'qr')
    await tx.execute(
      `UPDATE settings SET account_name = ?1, instructions = ?2,
         qr_is_sample = CASE WHEN qr_image_id IS ?3 THEN qr_is_sample ELSE 0 END,
         qr_image_id = ?3, updated_at = ?4 WHERE id = 1`,
      [value.accountName, value.instructions, value.imageId, Date.now()],
    )
    await removeUnusedImages(tx)
  })
}

export async function saveDeliverySettings(db: Db, value: z.output<typeof deliverySettingsSchema>) {
  await db.execute(
    `UPDATE settings SET delivery_enabled = ?, delivery_fee_centavos = ?, delivery_note = ?, pickup_enabled = ?, pickup_address = ?, updated_at = ? WHERE id = 1`,
    [
      value.deliveryEnabled ? 1 : 0,
      value.deliveryFee,
      value.deliveryNote,
      value.pickupEnabled ? 1 : 0,
      value.pickupAddress,
      Date.now(),
    ],
  )
}

export async function saveLinks(db: Db, value: z.output<typeof linksSettingsSchema>) {
  await db.tx(async (tx) => {
    const before = await tx.execute('SELECT url FROM social_links WHERE is_sample = 1')
    const samples = new Set(before.rows.map((row) => str(row.url)))
    await tx.execute('DELETE FROM social_links')
    for (const [position, link] of value.links.entries()) {
      await tx.execute('INSERT INTO social_links (position, label, url, is_sample) VALUES (?, ?, ?, ?)', [
        position,
        link.label,
        link.url,
        samples.has(link.url) ? 1 : 0,
      ])
    }
  })
}

export async function saveStorageSettings(db: Db, value: z.output<typeof storageSettingsSchema>) {
  await db.execute('UPDATE settings SET storage_limit_mb = ?, updated_at = ? WHERE id = 1', [value.limitMb, Date.now()])
}

const ESTIMATE_TABLES = {
  images: 'length(bytes) + 120',
  orders: '700',
  order_items: '200',
  payment_submissions: '200',
  order_events: '150',
  export_batches: 'coalesce(length(file), 0) + 200',
  archived_orders: '120',
  products: 'length(description) + 400',
} as const

export async function storageUsed(db: Db): Promise<{ bytes: number; estimated: boolean }> {
  try {
    const [pages, free, size] = await Promise.all(
      ['page_count', 'freelist_count', 'page_size'].map(async (name) => {
        const row = (await db.execute(`PRAGMA ${name}`)).rows[0]
        if (!row) throw new Error('unavailable')
        return num(row[0])
      }),
    )
    const bytes = (pages! - free!) * size!
    if (!Number.isFinite(bytes) || bytes <= 0) throw new Error('unavailable')
    return { bytes, estimated: false }
  } catch {
    let bytes = 0
    for (const [table, size] of Object.entries(ESTIMATE_TABLES)) {
      bytes += num((await db.execute(`SELECT coalesce(sum(${size}), 0) AS bytes FROM ${table}`)).rows[0]?.bytes)
    }
    return { bytes, estimated: true }
  }
}
