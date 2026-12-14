import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { newId, newToken, sha256 } from './crypto.ts'
import { num, str, type Db } from './db.ts'
import { AppError } from './errors.ts'
import { clearLimit, LIMITS, takeLimit } from './ratelimit.ts'
import { loginSchema, newAdminSchema } from './validation.ts'

const COST = { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }
export const SESSION_MS = 7 * 24 * 60 * 60 * 1000

export type Admin = { id: string; username: string }

function scrypt(password: string, salt: Buffer, cost = COST): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCallback(password.normalize('NFKC'), salt, 32, cost, (error, key) => (error ? reject(error) : resolve(key))),
  )
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt)
  return `scrypt$${COST.N}$${COST.r}$${COST.p}$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, N, r, p, salt, key] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !key) return false
  const expected = Buffer.from(key, 'base64')
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), {
    N: Number(N),
    r: Number(r),
    p: Number(p),
    maxmem: COST.maxmem,
  })
  return expected.length === actual.length && timingSafeEqual(expected, actual)
}

let decoy: Promise<string> | undefined

export async function login(db: Db, input: unknown, address: string, now = Date.now()) {
  const { username, password } = loginSchema.parse(input)
  await takeLimit(db, LIMITS.loginAddress, address, now)
  await takeLimit(db, LIMITS.loginUser, username, now)
  const found = (await db.execute('SELECT id, username, password_hash FROM admins WHERE username = ?', [username])).rows[0]
  decoy ??= hashPassword('not a real password')
  const matches = await verifyPassword(password, found ? str(found.password_hash) : await decoy)
  if (!found || !matches) {
    throw new AppError('wrong_login', 'That username and password do not match. Check both and try again.', 401)
  }
  await clearLimit(db, LIMITS.loginAddress, address)
  await clearLimit(db, LIMITS.loginUser, username)
  const token = newToken()
  await db.execute('DELETE FROM sessions WHERE expires_at <= ?', [now])
  await db.execute('INSERT INTO sessions (token_hash, admin_id, expires_at) VALUES (?, ?, ?)', [
    sha256(token),
    str(found.id),
    now + SESSION_MS,
  ])
  return { token, expiresAt: now + SESSION_MS }
}

export async function adminForToken(db: Db, token: string | undefined, now = Date.now()): Promise<Admin | null> {
  if (!token || token.length > 100) return null
  const row = (
    await db.execute(
      `SELECT a.id, a.username, s.expires_at FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ?`,
      [sha256(token)],
    )
  ).rows[0]
  if (!row || num(row.expires_at) <= now) return null
  return { id: str(row.id), username: str(row.username) }
}

export async function logout(db: Db, token: string | undefined): Promise<void> {
  if (token) await db.execute('DELETE FROM sessions WHERE token_hash = ?', [sha256(token)])
}

export async function createAdmin(db: Db, input: unknown, options: { reset?: boolean } = {}) {
  const { username, password } = newAdminSchema.parse(input)
  const passwordHash = await hashPassword(password)
  return db.tx(async (tx) => {
    const existing = (await tx.execute('SELECT id FROM admins WHERE username = ?', [username])).rows[0]
    if (existing && !options.reset) {
      throw new AppError('exists', 'That username already exists. Add --reset to give it a new password.', 409)
    }
    if (existing) {
      await tx.execute('UPDATE admins SET password_hash = ? WHERE id = ?', [passwordHash, str(existing.id)])
      await tx.execute('DELETE FROM sessions WHERE admin_id = ?', [str(existing.id)])
      return { username, reset: true }
    }
    await tx.execute('INSERT INTO admins (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)', [
      newId(),
      username,
      passwordHash,
      Date.now(),
    ])
    return { username, reset: false }
  })
}
