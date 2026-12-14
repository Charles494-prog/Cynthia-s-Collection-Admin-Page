import { cookies } from 'next/headers'
import { logout } from '@store/core/auth'
import { getDb } from '@store/core/db'
import { assertSameOrigin, errorResponse, json } from '@store/core/http'
import { SESSION_COOKIE, sessionCookie, sessionToken } from '@/lib/auth'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    await logout(getDb(), await sessionToken())
    ;(await cookies()).set(SESSION_COOKIE, '', { ...sessionCookie, maxAge: 0 })
    return json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
