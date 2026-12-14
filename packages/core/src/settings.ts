import { num, optional, str, type Db } from './db.ts'

export type SocialLink = { label: string; url: string; isSample: boolean }

export type Settings = {
  storeName: string
  heroTitle: string
  heroText: string
  storyTitle: string
  storyText: string
  qrImageId: string | null
  qrIsSample: boolean
  accountName: string
  instructions: string
  deliveryEnabled: boolean
  deliveryFeeCentavos: number
  deliveryNote: string
  pickupEnabled: boolean
  pickupAddress: string
  storageLimitMb: number | null
  updatedAt: number
}

export async function getSettings(db: Db): Promise<Settings> {
  const row = (await db.execute('SELECT * FROM settings WHERE id = 1')).rows[0]
  if (!row) throw new Error('Settings are missing. Run the database migration.')
  return {
    storeName: str(row.store_name),
    heroTitle: str(row.hero_title),
    heroText: str(row.hero_text),
    storyTitle: str(row.story_title),
    storyText: str(row.story_text),
    qrImageId: optional(row.qr_image_id),
    qrIsSample: num(row.qr_is_sample) === 1,
    accountName: str(row.account_name),
    instructions: str(row.instructions),
    deliveryEnabled: num(row.delivery_enabled) === 1,
    deliveryFeeCentavos: num(row.delivery_fee_centavos),
    deliveryNote: str(row.delivery_note),
    pickupEnabled: num(row.pickup_enabled) === 1,
    pickupAddress: str(row.pickup_address),
    storageLimitMb: row.storage_limit_mb === null ? null : num(row.storage_limit_mb),
    updatedAt: num(row.updated_at),
  }
}

export async function getLinks(db: Db): Promise<SocialLink[]> {
  const result = await db.execute('SELECT label, url, is_sample FROM social_links ORDER BY position')
  return result.rows.map((row) => ({ label: str(row.label), url: str(row.url), isSample: num(row.is_sample) === 1 }))
}
