import { z } from 'zod'
import { manilaDayStart } from './dates.ts'
import { parseWebLink } from './links.ts'
import { parsePeso } from './money.ts'

export const MAX_QTY = 99
export const MAX_LINES = 40

export function normalizeMobile(input: string): string | null {
  const clean = input.replace(/[\s().-]/g, '')
  const match = /^(?:\+?63|0)?(9\d{9})$/.exec(clean)
  return match ? `0${match[1]}` : null
}

export function formatMobile(mobile: string): string {
  return /^09\d{9}$/.test(mobile)
    ? `${mobile.slice(0, 4)} ${mobile.slice(4, 7)} ${mobile.slice(7)}`
    : mobile
}

export function normalizeReference(input: string): string | null {
  const clean = input.replace(/[\s-]/g, '').toUpperCase()
  if (!/^[A-Z0-9]{6,30}$/.test(clean)) return null
  if ((clean.match(/\d/g) ?? []).length < 4) return null
  return clean
}

const hasControl = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/

function text(label: string, max: number, min = 0) {
  return z
    .string({ error: `Enter ${label}.` })
    .transform((value) => value.replace(/\r\n?/g, '\n').trim())
    .refine((value) => !hasControl.test(value), { error: 'Remove the unusual characters.' })
    .refine((value) => value.length >= min, {
      error: min > 1 ? `Enter ${label}. Use at least ${min} characters.` : `Enter ${label}.`,
    })
    .refine((value) => value.length <= max, { error: `Keep this under ${max} characters.` })
}

const mobile = (message: string) =>
  z.string({ error: message }).max(40, message).transform((value, ctx) => {
    const normalized = normalizeMobile(value)
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message })
      return z.NEVER
    }
    return normalized
  })

const peso = (message: string) =>
  z.string({ error: message }).max(20, message).transform((value, ctx) => {
    const centavos = parsePeso(value)
    if (centavos === null) {
      ctx.addIssue({ code: 'custom', message })
      return z.NEVER
    }
    return centavos
  })

const whole = (message: string, max: number) =>
  z.coerce.number({ error: message }).int(message).min(0, message).max(max, message)

const id = z.uuid({ error: 'Something is missing. Reload the page and try again.' })

export const cartLineSchema = z.object({
  productId: id,
  qty: z
    .number({ error: 'Choose a quantity.' })
    .int('Choose a whole number.')
    .min(1, 'Choose at least 1.')
    .max(MAX_QTY, `The most you can order at once is ${MAX_QTY}.`),
})

export const cartSchema = z.object({
  lines: z.array(cartLineSchema).max(MAX_LINES, 'Your cart has too many different products.'),
})

export const orderSchema = z
  .object({
    idempotencyKey: id,
    lines: z
      .array(cartLineSchema, { error: 'Your cart is empty.' })
      .min(1, 'Your cart is empty. Add a product first.')
      .max(MAX_LINES, 'Your cart has too many different products.'),
    expectedTotalCentavos: z.number().int().min(0),
    name: text('your name', 80, 2),
    mobile: mobile('Enter a Philippine mobile number, like 0917 123 4567.'),
    method: z.enum(['delivery', 'pickup'], { error: 'Choose delivery or pickup.' }),
    address: text('your delivery address', 300).optional().default(''),
    note: text('a note', 300).optional().default(''),
  })
  .refine((value) => value.method !== 'delivery' || (typeof value.address === 'string' && value.address.trim().length >= 10), {
    path: ['address'],
    error: 'Enter your full address: house number, street, barangay and city.',
    when: ({ value }) => typeof value === 'object' && value !== null,
  })
  .transform((value) => ({ ...value, address: value.method === 'pickup' ? '' : value.address }))

export type OrderInput = z.output<typeof orderSchema>

export const paymentSchema = z.discriminatedUnion(
  'kind',
  [
    z.object({
      kind: z.literal('gcash'),
      value: mobile('Enter the GCash number you paid from, like 0917 123 4567.'),
    }),
    z.object({
      kind: z.literal('reference'),
      value: z
        .string({ error: 'Enter the reference number from your receipt.' })
        .max(60, 'That is too long for a reference number.')
        .transform((value, ctx) => {
          if (normalizeMobile(value)) {
            ctx.addIssue({
              code: 'custom',
              message: 'That looks like a mobile number. Choose “GCash number” instead.',
            })
            return z.NEVER
          }
          const normalized = normalizeReference(value)
          if (!normalized) {
            ctx.addIssue({
              code: 'custom',
              message: 'Enter the reference number from your receipt: 6 to 30 letters and numbers.',
            })
            return z.NEVER
          }
          return normalized
        }),
    }),
  ],
  { error: 'Choose GCash number or reference number.' },
)

export type PaymentInput = z.output<typeof paymentSchema>

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'Enter your username.').max(60, 'Enter your username.'),
  password: z.string().min(1, 'Enter your password.').max(200, 'That password is too long.'),
})

export const newAdminSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,40}$/, 'Use 3 to 40 letters, numbers, dots or dashes for the username.'),
  password: z.string().min(12, 'Use at least 12 characters for the password.').max(200, 'That password is too long.'),
})

export const statusChangeSchema = z
  .object({
    to: z.enum(['confirmed', 'payment_not_found', 'preparing', 'completed', 'cancelled']),
    version: z.number().int().min(1),
    reason: text('a reason', 300).optional().default(''),
  })
  .superRefine((value, ctx) => {
    if ((value.to === 'payment_not_found' || value.to === 'cancelled') && value.reason.length < 5) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'Write a short reason. The customer will see it.',
      })
    }
  })

export const noteSchema = z.object({
  version: z.number().int().min(1),
  note: text('a note', 1000),
})

export const productSchema = z.object({
  name: text('a product name', 80, 2),
  summary: text('a short line', 120),
  description: text('a description', 2000),
  price: peso('Enter a price in pesos, like 250 or 249.50.').refine((value) => value > 0, {
    error: 'The price must be more than ₱0.',
  }),
  unit: text('a size or unit, like 250 g jar', 40, 1),
  stock: whole('Enter how many you have, as a whole number.', 100000),
  stockWas: whole('Reload the page and try again.', 100000).optional(),
  hidden: z.boolean().optional().default(false),
  imageId: z.uuid().nullable().optional().default(null),
})

export type ProductInput = z.output<typeof productSchema>

export const storeSettingsSchema = z.object({
  storeName: text('your store name', 60, 1),
  heroTitle: text('a headline', 80, 3),
  heroText: text('a short introduction', 240, 3),
  storyTitle: text('a story title', 80, 3),
  storyText: text('your story', 1200, 3),
})

export const paymentSettingsSchema = z.object({
  accountName: text('the account name', 80, 2),
  instructions: text('instructions', 600),
  imageId: z.uuid().nullable().optional().default(null),
})

export const deliverySettingsSchema = z
  .object({
    deliveryEnabled: z.boolean(),
    deliveryFee: peso('Enter a fee in pesos, or 0 for free.'),
    deliveryNote: text('a delivery note', 200),
    pickupEnabled: z.boolean(),
    pickupAddress: text('a pickup address', 300),
  })
  .superRefine((value, ctx) => {
    if (!value.deliveryEnabled && !value.pickupEnabled) {
      ctx.addIssue({
        code: 'custom',
        path: ['deliveryEnabled'],
        message: 'Keep at least one on, or customers cannot order.',
      })
    }
    if (value.pickupEnabled && value.pickupAddress.length < 5) {
      ctx.addIssue({ code: 'custom', path: ['pickupAddress'], message: 'Tell customers where to pick up.' })
    }
  })

export const linksSettingsSchema = z.object({
  links: z
    .array(
      z.object({
        label: text('a label', 40, 1),
        url: z.string().max(500, 'That link is too long.').transform((value, ctx) => {
          const url = parseWebLink(value)
          if (!url) {
            ctx.addIssue({
              code: 'custom',
              message: 'Enter a web link that starts with https://, like https://facebook.com/yourpage.',
            })
            return z.NEVER
          }
          return url
        }),
      }),
    )
    .max(8, 'You can add up to 8 links.'),
})

export const storageSettingsSchema = z.object({
  limitMb: z
    .union([z.literal(''), z.coerce.number().int().min(1).max(1000000)], {
      error: 'Enter a whole number of megabytes, or leave it empty.',
    })
    .transform((value) => (value === '' ? null : value)),
})

const day = z.string().refine((value) => manilaDayStart(value) !== null, { error: 'Choose a date.' })

export const exportRangeSchema = z
  .object({ from: day, to: day })
  .refine((value) => value.from <= value.to, {
    error: 'The first date must be before the last date.',
    path: ['to'],
  })

export const clearExportSchema = z.object({
  confirmedSaved: z.literal(true, { error: 'Tick the box first to say the file is saved.' }),
})

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.map(String).join('.') || 'form'
    fields[key] ??= issue.message
  }
  return fields
}
