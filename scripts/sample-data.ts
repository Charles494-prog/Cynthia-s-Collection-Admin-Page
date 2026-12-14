import { readFileSync } from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import type { Db } from '../packages/core/src/db.ts'
import { saveImage } from '../packages/core/src/images.ts'
import { createProduct } from '../packages/core/src/products.ts'
import { root } from './env.mjs'

const PRODUCTS = [
  {
    photo: 'honey',
    name: 'Raw Wild Honey',
    summary: 'Thick, golden and unheated.',
    description:
      'Sample product. Honey poured straight into the jar, with nothing added and nothing taken away. Stir it into warm drinks, spread it on bread, or enjoy it by the spoon.\n\nKeep it in a cool, dry place. It may turn grainy over time, which is normal for raw honey.',
    price: 32000,
    unit: '350 g jar',
    stock: 24,
  },
  {
    photo: 'coconut-oil',
    name: 'Virgin Coconut Oil',
    summary: 'Cold-pressed from fresh coconut.',
    description:
      'Sample product. Pressed from fresh coconut meat, with a light, clean scent. Use it for cooking and baking, or as a simple oil for skin and hair.\n\nIt turns solid when cool and clear when warm. Both are normal.',
    price: 28000,
    unit: '250 ml jar',
    stock: 30,
  },
  {
    photo: 'turmeric',
    name: 'Turmeric Powder',
    summary: 'Sun-dried, then finely ground.',
    description:
      'Sample product. Whole turmeric, dried and ground with nothing mixed in. Add it to rice, stews and curries, or steep it with ginger for a warm drink.',
    price: 14500,
    unit: '100 g pouch',
    stock: 40,
  },
  {
    photo: 'cacao',
    name: 'Cacao Beans',
    summary: 'Whole beans, gently roasted.',
    description:
      'Sample product. Whole roasted cacao with a deep, bittersweet taste. Crush it over fruit and oats, or grind it for a rich hot chocolate.',
    price: 26000,
    unit: '250 g pouch',
    stock: 18,
  },
  {
    photo: 'cane-sugar',
    name: 'Raw Cane Sugar',
    summary: 'Unbleached, with a caramel note.',
    description:
      'Sample product. Cane sugar left in its natural brown color, pressed into cubes. Good in coffee, tea and home baking.',
    price: 12000,
    unit: '400 g box',
    stock: 35,
  },
  {
    photo: 'herbal-tea',
    name: 'Garden Herbal Tea',
    summary: 'Whole leaves, caffeine-free.',
    description:
      'Sample product. Dried garden leaves for a light, calming cup. Steep a pinch in hot water for five minutes.',
    price: 18000,
    unit: '50 g tin',
    stock: 0,
  },
]

async function sampleQr(): Promise<Buffer> {
  const cells: string[] = []
  let seed = 7
  for (let y = 0; y < 25; y++) {
    for (let x = 0; x < 25; x++) {
      seed = (seed * 1103515245 + 12345) % 2147483648
      const inBand = y >= 9 && y <= 15
      if (!inBand && seed % 100 < 46) cells.push(`<circle cx="${80 + x * 35}" cy="${80 + y * 35}" r="12"/>`)
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000"><rect width="1000" height="1000" fill="#fff"/><g fill="#a9b8ac">${cells.join('')}</g><g font-family="Helvetica, Arial, sans-serif" text-anchor="middle" fill="#16301f"><text x="500" y="500" font-size="150" font-weight="700" letter-spacing="6">SAMPLE</text><text x="500" y="568" font-size="46">Not a real QR. Do not pay.</text></g></svg>`
  return sharp(Buffer.from(svg)).png().toBuffer()
}

export async function seedSamples(db: Db): Promise<boolean> {
  if ((await db.execute('SELECT 1 FROM products LIMIT 1')).rows.length) return false
  for (const { photo, price, ...product } of PRODUCTS) {
    const imageId = await saveImage(db, readFileSync(path.join(root, 'scripts/sample-photos', `${photo}.webp`)), 'product')
    await createProduct(db, { ...product, price, imageId, hidden: false }, { isSample: true })
  }
  const qr = await saveImage(db, await sampleQr(), 'qr')
  await db.execute(
    `UPDATE settings SET qr_image_id = ?, qr_is_sample = 1, account_name = 'Sample Account Name',
       instructions = ?, delivery_note = ?, pickup_enabled = 1, pickup_address = ?, updated_at = ? WHERE id = 1`,
    [
      qr,
      'Open your bank or e-wallet app, scan the QR, and pay the exact amount. Keep your receipt until we confirm.',
      'We will message you to arrange delivery.',
      'Sample address: replace this in Settings',
      Date.now(),
    ],
  )
  const links = [
    ['Facebook (sample)', 'https://example.com/facebook'],
    ['Messenger (sample)', 'https://example.com/messenger'],
    ['Instagram (sample)', 'https://example.com/instagram'],
  ]
  for (const [position, [label, url]] of links.entries()) {
    await db.execute('INSERT INTO social_links (position, label, url, is_sample) VALUES (?, ?, ?, 1)', [position, label!, url!])
  }
  return true
}
