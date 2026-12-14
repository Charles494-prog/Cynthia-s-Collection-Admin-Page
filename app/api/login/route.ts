import { cookies } from 'next/headers'
import { login } from '@store/core/auth'
import { getDb } from '@store/core/db'
import { assertSameOrigin, clientAddress, errorResponse, json, readJson } from '@store/core/http'
import { SESSION_COOKIE, sessionCookie } from '@/lib/auth'

export async function POST(request: Request) {
  try {
    assertSameOrigin(request)
    const session = await login(getDb(), await readJson(request, 4096), clientAddress(request))
    ;(await cookies()).set(SESSION_COOKIE, session.token, { ...sessionCookie, expires: new Date(session.expiresAt) })
    return json({ ok: true })
  } catch (error) {
    return errorResponse(error)
  }
}
