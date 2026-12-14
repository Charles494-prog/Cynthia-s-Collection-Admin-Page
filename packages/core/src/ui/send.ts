import type { ErrorBody } from '../errors.ts'

export type SendResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string; message: string; fields: Record<string, string>; data: unknown }

export async function send<T>(url: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<SendResult<T>> {
  try {
    const response = await fetch(url, {
      method: init.method ?? 'POST',
      headers: init.form ? undefined : { 'content-type': 'application/json' },
      body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
    })
    const payload = (await response.json().catch(() => null)) as (T & Partial<ErrorBody>) | null
    if (response.ok && payload) return { ok: true, data: payload }
    return {
      ok: false,
      status: response.status,
      code: payload?.error?.code ?? 'server',
      message: payload?.error?.message ?? 'Something went wrong on our side. Please try again.',
      fields: payload?.error?.fields ?? {},
      data: payload?.error?.data,
    }
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'offline',
      message: 'We could not reach the website. Check your internet connection and try again.',
      fields: {},
      data: undefined,
    }
  }
}
