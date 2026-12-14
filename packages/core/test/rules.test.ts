import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { excelSerial, manilaDayEnd, manilaDayStart } from '../src/dates.ts'
import { assertSameOrigin } from '../src/http.ts'
import { prepareImage } from '../src/images.ts'
import { linkBrand, parseWebLink } from '../src/links.ts'
import { formatPeso, orderTotal, parsePeso, subtotal } from '../src/money.ts'
import { matchesSearch } from '../src/search.ts'
import { adminNextStatuses, canAdminMove, canCustomerSubmitPayment, ORDER_STATUSES } from '../src/status.ts'
import { formatMobile, normalizeMobile, normalizeReference, orderSchema, paymentSchema } from '../src/validation.ts'

describe('money', () => {
  it('reads pesos into whole centavos', () => {
    expect(parsePeso('249.50')).toBe(24950)
    expect(parsePeso('₱1,250')).toBe(125000)
    expect(parsePeso('0.1')).toBe(10)
    expect(parsePeso('19.99')).toBe(1999)
  })
  it.each(['', '-5', '1.234', 'abc', '1e5', '99999999'])('refuses %j', (value) => expect(parsePeso(value)).toBeNull())
  it('shows pesos', () => {
    expect(formatPeso(123456789)).toBe('₱1,234,567.89')
    expect(formatPeso(5)).toBe('₱0.05')
  })
  it('adds lines and delivery exactly', () => {
    const lines = [
      { priceCentavos: 1999, qty: 3 },
      { priceCentavos: 10, qty: 7 },
    ]
    expect(subtotal(lines)).toBe(6067)
    expect(orderTotal(lines, 5000)).toBe(11067)
  })
  it('refuses unsafe amounts', () => {
    expect(() => subtotal([{ priceCentavos: 1.5, qty: 1 }])).toThrow()
    expect(() => subtotal([{ priceCentavos: 100, qty: -1 }])).toThrow()
    expect(() => subtotal([{ priceCentavos: Number.MAX_SAFE_INTEGER, qty: 2 }])).toThrow()
  })
})

describe('mobile and reference numbers', () => {
  it.each(['09171234567', '+63 917 123 4567', '639171234567', '9171234567', '(0917) 123-4567'])('accepts %s', (value) =>
    expect(normalizeMobile(value)).toBe('09171234567'),
  )
  it.each(['0917123456', '091712345678', '08171234567', '+1 917 123 4567', 'hello', '', '٠٩١٧١٢٣٤٥٦٧'])('refuses %s', (value) =>
    expect(normalizeMobile(value)).toBeNull(),
  )
  it('formats a mobile number', () => expect(formatMobile('09171234567')).toBe('0917 123 4567'))
  it('cleans a reference', () => expect(normalizeReference('1234 567-890123')).toBe('1234567890123'))
  it.each(['12345', 'ABCDEFGH', '123456<b>', '1'.repeat(31)])('refuses reference %s', (value) =>
    expect(normalizeReference(value)).toBeNull(),
  )
  it('points out a mobile number typed as a reference', () => {
    const result = paymentSchema.safeParse({ kind: 'reference', value: '0917 123 4567' })
    expect(result.error?.issues[0]?.message).toContain('GCash number')
  })
})

describe('order form', () => {
  const base = {
    idempotencyKey: '5b7d3b52-6a0f-4b59-9d0a-0d4c5c4f4c11',
    lines: [{ productId: '5b7d3b52-6a0f-4b59-9d0a-0d4c5c4f4c12', qty: 1 }],
    expectedTotalCentavos: 100,
    name: 'Sample Buyer',
    mobile: '09171234567',
    method: 'delivery',
    address: '1 Sample Street, Sample City',
  }
  it('accepts a full order', () => expect(orderSchema.safeParse(base).success).toBe(true))
  it.each([
    ['empty cart', { lines: [] }],
    ['zero quantity', { lines: [{ ...base.lines[0], qty: 0 }] }],
    ['half quantity', { lines: [{ ...base.lines[0], qty: 1.5 }] }],
    ['negative quantity', { lines: [{ ...base.lines[0], qty: -2 }] }],
    ['huge quantity', { lines: [{ ...base.lines[0], qty: 100 }] }],
    ['text quantity', { lines: [{ ...base.lines[0], qty: '2' }] }],
    ['missing name', { name: ' ' }],
    ['bad mobile', { mobile: '12345' }],
    ['no address', { address: '' }],
    ['long note', { note: 'x'.repeat(301) }],
    ['control characters', { name: 'Sam\u0000ple' }],
  ])('refuses %s', (_name, change) => expect(orderSchema.safeParse({ ...base, ...change }).success).toBe(false))
  it('reports a bad mobile and a missing address together', () => {
    const result = orderSchema.safeParse({ ...base, mobile: '123', address: '' })
    expect(result.error?.issues.map((issue) => issue.path[0])).toEqual(['mobile', 'address'])
  })
  it('needs no address for pickup', () =>
    expect(orderSchema.parse({ ...base, method: 'pickup', address: 'ignored' }).address).toBe(''))
})

describe('statuses', () => {
  it('allows only these host changes', () => {
    const allowed = ORDER_STATUSES.flatMap((from) => adminNextStatuses(from).map((to) => `${from}>${to}`))
    expect(allowed).toMatchInlineSnapshot(`
      [
        "awaiting_payment>confirmed",
        "awaiting_payment>cancelled",
        "checking>confirmed",
        "checking>payment_not_found",
        "checking>cancelled",
        "payment_not_found>confirmed",
        "payment_not_found>cancelled",
        "confirmed>preparing",
        "confirmed>cancelled",
        "preparing>completed",
        "preparing>cancelled",
      ]
    `)
  })
  it('keeps finished orders finished', () => {
    for (const to of ORDER_STATUSES) {
      expect(canAdminMove('completed', to)).toBe(false)
      expect(canAdminMove('cancelled', to)).toBe(false)
    }
  })
  it('takes payment details only while waiting', () =>
    expect(ORDER_STATUSES.filter(canCustomerSubmitPayment)).toEqual(['awaiting_payment', 'payment_not_found']))
})

describe('links', () => {
  it('accepts web links', () => {
    expect(parseWebLink('facebook.com/shop')).toBe('https://facebook.com/shop')
    expect(parseWebLink('http://m.me/shop')).toBe('http://m.me/shop')
  })
  it.each(['javascript:alert(1)', 'data:text/html,hi', 'JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'ftp://a.com', 'https://user:pw@a.com', 'nothing', ''])(
    'refuses %j',
    (value) => expect(parseWebLink(value)).toBeNull(),
  )
  it('knows brands by exact domain', () => {
    expect(linkBrand('https://www.facebook.com/x')).toBe('facebook')
    expect(linkBrand('https://notfacebook.com/x')).toBe('link')
  })
})

describe('dates', () => {
  it('uses Philippine days', () => {
    expect(manilaDayStart('2026-01-01')).toBe(Date.UTC(2025, 11, 31, 16))
    expect(manilaDayEnd('2026-01-01')).toBe(Date.UTC(2026, 0, 1, 16))
    expect(manilaDayStart('2026-02-30')).toBeNull()
    expect(excelSerial(Date.UTC(2025, 11, 31, 16))).toBe(46023)
  })
})

describe('photos', () => {
  const photo = (width = 400) => sharp({ create: { width, height: 400, channels: 3, background: '#3a7' } })
  it('resizes and re-encodes', async () => {
    const big = await photo(3000).jpeg().toBuffer()
    const result = await prepareImage(big, 'product')
    expect(result.width).toBe(1200)
    expect(result.mime).toBe('image/webp')
  })
  it('keeps a QR as PNG', async () => expect((await prepareImage(await photo().png().toBuffer(), 'qr')).mime).toBe('image/png'))
  it.each([
    ['svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><script>1</script></svg>')],
    ['html called a png', Buffer.from('<html><script>alert(1)</script></html>')],
    ['broken png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(200)])],
    ['empty', Buffer.alloc(0)],
    ['too large', Buffer.alloc(4 * 1024 * 1024 + 1, 0xff)],
  ])('refuses %s', async (_name, bytes) => {
    await expect(prepareImage(bytes, 'product')).rejects.toMatchObject({ code: 'bad_image' })
  })
  it('refuses a gif and a tiny photo', async () => {
    await expect(prepareImage(await photo().gif().toBuffer(), 'product')).rejects.toMatchObject({ code: 'bad_image' })
    await expect(prepareImage(await photo(50).png().toBuffer(), 'product')).rejects.toMatchObject({ code: 'bad_image' })
  })
})

describe('request safety', () => {
  it('refuses requests from other websites', () => {
    const request = (headers: Record<string, string>) => new Request('http://shop.test/api', { method: 'POST', headers: { host: 'shop.test', ...headers } })
    expect(() => assertSameOrigin(request({ origin: 'http://shop.test' }))).not.toThrow()
    expect(() => assertSameOrigin(request({ origin: 'http://evil.test' }))).toThrow()
    expect(() => assertSameOrigin(request({ origin: 'null' }))).toThrow()
    expect(() => assertSameOrigin(request({}))).toThrow()
    expect(() => assertSameOrigin(request({ origin: 'http://shop.test', 'sec-fetch-site': 'cross-site' }))).toThrow()
  })
})

describe('product search', () => {
  it.each(['', '  ', 'honey', 'HONEY raw', 'hon', 'pina', '350'])('finds with %j', (search) =>
    expect(matchesSearch('Raw Wild Honey Piña 350 g jar', search)).toBe(true))
  it.each(['tea', 'honey tea'])('leaves out %j', (search) => expect(matchesSearch('Raw Wild Honey', search)).toBe(false))
})
