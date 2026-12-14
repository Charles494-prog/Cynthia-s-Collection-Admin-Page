const ZONE = 'Asia/Manila'
const OFFSET_MS = 8 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

const dateTime = new Intl.DateTimeFormat('en-PH', {
  timeZone: ZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const dateOnly = new Intl.DateTimeFormat('en-PH', {
  timeZone: ZONE,
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

export function formatDateTime(ms: number): string {
  return dateTime.format(ms)
}

export function formatDate(ms: number): string {
  return dateOnly.format(ms)
}

export function manilaDay(ms: number): string {
  return new Date(ms + OFFSET_MS).toISOString().slice(0, 10)
}

export function manilaDayStart(day: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null
  const utc = Date.parse(`${day}T00:00:00Z`)
  if (Number.isNaN(utc) || new Date(utc).toISOString().slice(0, 10) !== day) return null
  return utc - OFFSET_MS
}

export function manilaDayEnd(day: string): number | null {
  const start = manilaDayStart(day)
  return start === null ? null : start + DAY_MS
}

export function excelSerial(ms: number): number {
  return (ms + OFFSET_MS) / DAY_MS + 25569
}
