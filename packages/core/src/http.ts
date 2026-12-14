import { z } from 'zod'
import { AppError, type ErrorBody } from './errors.ts'
import { fieldErrors } from './validation.ts'

const NO_STORE = { 'cache-control': 'no-store' }

export function json(data: unknown, init: ResponseInit = {}): Response {
  return Response.json(data, { ...init, headers: { ...NO_STORE, ...init.headers } })
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  let originHost: string | null = null
  try {
    originHost = origin ? new URL(origin).host : null
  } catch {
    originHost = null
  }
  const site = request.headers.get('sec-fetch-site')
  if (!originHost || originHost !== host || (site !== null && site !== 'same-origin')) {
    throw new AppError('bad_origin', 'This request did not come from this website. Reload the page and try again.', 403)
  }
}

export function clientAddress(request: Request): string {
  const platform = process.env.VERCEL ? request.headers.get('x-vercel-forwarded-for') : null
  const forwarded = request.headers.get('x-forwarded-for')?.split(',') ?? []
  return platform ?? forwarded.at(-1)?.trim() ?? 'unknown'
}

export async function readJson(request: Request, maxBytes = 64 * 1024): Promise<unknown> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new AppError('bad_request', 'This request could not be read.', 415)
  }
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) {
    throw new AppError('too_large', 'That is too much information to send at once.', 413)
  }
  const body = await request.text()
  if (body.length > maxBytes) throw new AppError('too_large', 'That is too much information to send at once.', 413)
  try {
    return JSON.parse(body)
  } catch {
    throw new AppError('bad_request', 'This request could not be read.', 400)
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    const body: ErrorBody = { error: { code: error.code, message: error.message, data: error.data } }
    return json(body, { status: error.status })
  }
  if (error instanceof z.ZodError) {
    const fields = fieldErrors(error)
    const body: ErrorBody = {
      error: { code: 'invalid', message: Object.values(fields)[0] ?? 'Check the form and try again.', fields },
    }
    return json(body, { status: 422 })
  }
  const known = error as { name?: string; code?: string }
  console.error('request failed', { name: known?.name, code: known?.code })
  return json(
    { error: { code: 'server', message: 'Something went wrong on our side. Nothing was lost. Please try again.' } },
    { status: 500 },
  )
}
