import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { adminForToken, type Admin } from '@store/core/auth'
import { getDb } from '@store/core/db'
import { AppError } from '@store/core/errors'
import { assertSameOrigin, errorResponse } from '@store/core/http'

const production = process.env.NODE_ENV === 'production'
export const SESSION_COOKIE = production ? '__Host-host_session' : 'host_session'

export const sessionCookie = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' } as const

export async function sessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value
}

export const currentAdmin = cache(async (): Promise<Admin | null> => adminForToken(getDb(), await sessionToken()))

export async function requireAdmin(): Promise<Admin> {
  const admin = await currentAdmin()
  if (!admin) redirect('/login')
  return admin
}

async function signedIn(): Promise<Admin> {
  const admin = await currentAdmin()
  if (!admin) throw new AppError('signed_out', 'You are signed out. Sign in again, then repeat this step.', 401)
  return admin
}

export async function hostRead(work: (admin: Admin) => Promise<Response>): Promise<Response> {
  try {
    return await work(await signedIn())
  } catch (error) {
    return errorResponse(error)
  }
}

export async function hostAction(request: Request, work: (admin: Admin) => Promise<Response>): Promise<Response> {
  try {
    assertSameOrigin(request)
    return await work(await signedIn())
  } catch (error) {
    return errorResponse(error)
  }
}
