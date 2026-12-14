export function parseWebLink(input: string): string | null {
  const raw = input.trim()
  if (!raw || raw.length > 500) return null
  if (/[\u0000- \u007f]/.test(raw)) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username || url.password) return null
  if (!url.hostname.includes('.')) return null
  return url.toString()
}

const BRANDS = [
  ['messenger', ['m.me', 'messenger.com']],
  ['facebook', ['facebook.com', 'fb.com', 'fb.me']],
  ['instagram', ['instagram.com', 'ig.me']],
  ['tiktok', ['tiktok.com']],
  ['viber', ['viber.com', 'vb.me']],
  ['whatsapp', ['whatsapp.com', 'wa.me']],
  ['telegram', ['t.me', 'telegram.me']],
] as const

export type LinkBrand = (typeof BRANDS)[number][0] | 'link'

export function linkBrand(href: string): LinkBrand {
  let host: string
  try {
    host = new URL(href).hostname.toLowerCase()
  } catch {
    return 'link'
  }
  for (const [brand, domains] of BRANDS) {
    if (domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) return brand
  }
  return 'link'
}
