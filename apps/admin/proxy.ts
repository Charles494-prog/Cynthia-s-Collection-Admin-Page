import { NextResponse, type NextRequest } from 'next/server'
import { pageSecurity } from '@store/core/security'

export function proxy(request: NextRequest) {
  const { requestHeaders, responseHeaders } = pageSecurity(request.headers, request.nextUrl.pathname)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  for (const [name, value] of Object.entries(responseHeaders)) response.headers.set(name, value)
  return response
}

export const config = { matcher: ['/((?!_next/static|_next/image|photos/|icon).*)'] }
