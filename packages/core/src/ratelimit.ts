import { sha256 } from './crypto.ts'
import { num, type Db } from './db.ts'
import { AppError } from './errors.ts'

export type Limit = { name: string; max: number; windowMs: number; message: string }

const MINUTE = 60_000

export const LIMITS = {
  order: { name: 'order', max: 12, windowMs: 10 * MINUTE, message: 'That is a lot of orders in a short time.' },
  orderMobile: { name: 'order-mobile', max: 6, windowMs: 60 * MINUTE, message: 'This mobile number has several new orders already.' },
  payment: { name: 'payment', max: 8, windowMs: 10 * MINUTE, message: 'You have sent payment details several times.' },
  quote: { name: 'quote', max: 240, windowMs: MINUTE, message: 'You are going a little fast.' },
  loginAddress: { name: 'login-address', max: 8, windowMs: 15 * MINUTE, message: 'Too many sign-in attempts.' },
  loginUser: { name: 'login-user', max: 20, windowMs: 15 * MINUTE, message: 'Too many sign-in attempts.' },
} as const satisfies Record<string, Limit>

export async function takeLimit(db: Db, limit: Limit, subject: string, now = Date.now()): Promise<void> {
  const key = `${limit.name}:${sha256(subject).slice(0, 32)}`
  const result = await db.execute(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN reset_at <= ?3 THEN 1 ELSE count + 1 END,
       reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
     RETURNING count, reset_at`,
    [key, now + limit.windowMs, now],
  )
  const row = result.rows[0]
  if (num(row?.count) > limit.max) {
    const minutes = Math.max(1, Math.ceil((num(row?.reset_at) - now) / MINUTE))
    throw new AppError(
      'too_many',
      `${limit.message} Please wait ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} and try again.`,
      429,
    )
  }
  if (Math.random() < 0.02) await db.execute('DELETE FROM rate_limits WHERE reset_at <= ?', [now])
}

export async function clearLimit(db: Db, limit: Limit, subject: string): Promise<void> {
  await db.execute('DELETE FROM rate_limits WHERE key = ?', [`${limit.name}:${sha256(subject).slice(0, 32)}`])
}
