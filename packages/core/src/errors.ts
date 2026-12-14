export class AppError extends Error {
  code: string
  status: number
  data: unknown
  constructor(code: string, message: string, status = 400, data?: unknown) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.status = status
    this.data = data
  }
}

export type ErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string>; data?: unknown }
}
