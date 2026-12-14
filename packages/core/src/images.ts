import sharp from 'sharp'
import { newId } from './crypto.ts'
import { num, str, type Db, type Runner } from './db.ts'
import { AppError } from './errors.ts'

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024
const ACCEPTED = new Set(['jpeg', 'png', 'webp'])

export type ImagePurpose = 'product' | 'qr'

function looksAccepted(bytes: Buffer): boolean {
  const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  const webp = bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP'
  return png || jpeg || webp
}

export async function prepareImage(bytes: Buffer, purpose: ImagePurpose) {
  if (!bytes.length) throw new AppError('bad_image', 'Choose a photo first.')
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new AppError('bad_image', 'That photo is larger than 4 MB. Choose a smaller one.', 413)
  }
  const reject = () => new AppError('bad_image', 'Use a JPG, PNG or WebP photo. Other files are not accepted.', 415)
  if (!looksAccepted(bytes)) throw reject()
  try {
    const source = sharp(bytes, { limitInputPixels: 50_000_000, failOn: 'error' })
    const meta = await source.metadata()
    if (!meta.format || !ACCEPTED.has(meta.format)) throw reject()
    if (Math.min(meta.width, meta.height) < 200) {
      throw new AppError('bad_image', 'That photo is too small. Use one at least 200 pixels wide and tall.')
    }
    const upright = source.rotate()
    const output =
      purpose === 'qr'
        ? upright
            .flatten({ background: '#ffffff' })
            .resize({ width: 1000, height: 1400, fit: 'inside', withoutEnlargement: true })
            .png({ compressionLevel: 9, palette: true, quality: 100 })
        : upright
            .resize({ width: 1200, height: 1500, fit: 'inside', withoutEnlargement: true })
            .webp({ quality: 80 })
    const { data, info } = await output.toBuffer({ resolveWithObject: true })
    return { data, width: info.width, height: info.height, mime: purpose === 'qr' ? 'image/png' : 'image/webp' }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError('bad_image', 'That photo could not be opened. It may be damaged. Try another one.', 422)
  }
}

export async function saveImage(db: Runner, bytes: Buffer, purpose: ImagePurpose): Promise<string> {
  const image = await prepareImage(bytes, purpose)
  const id = newId()
  await db.execute(
    'INSERT INTO images (id, purpose, mime, bytes, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, purpose, image.mime, image.data, image.width, image.height, Date.now()],
  )
  return id
}

export async function readImage(db: Db, id: string) {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null
  const row = (await db.execute('SELECT mime, bytes FROM images WHERE id = ?', [id])).rows[0]
  if (!row) return null
  return { mime: str(row.mime), bytes: Buffer.from(row.bytes as ArrayBuffer) }
}

export async function assertImage(db: Runner, id: string | null, purpose: ImagePurpose): Promise<void> {
  if (!id) return
  const row = await db.execute('SELECT 1 FROM images WHERE id = ? AND purpose = ?', [id, purpose])
  if (!row.rows.length) throw new AppError('bad_image', 'That photo is no longer available. Upload it again.')
}

export async function removeUnusedImages(db: Runner, now = Date.now()): Promise<number> {
  const result = await db.execute(
    `DELETE FROM images WHERE created_at < ?
       AND id NOT IN (SELECT image_id FROM products WHERE image_id IS NOT NULL)
       AND id NOT IN (SELECT qr_image_id FROM settings WHERE qr_image_id IS NOT NULL)`,
    [now - 60 * 60 * 1000],
  )
  return num(result.rowsAffected)
}
