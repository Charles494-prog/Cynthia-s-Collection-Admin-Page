import '@store/core/styles/base.css'
import './admin.css'
import type { Metadata, Viewport } from 'next'
import { getDb } from '@store/core/db'
import { getSettings } from '@store/core/settings'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const { storeName } = await getSettings(getDb())
  return {
    title: { default: `${storeName} Host`, template: `%s | ${storeName} Host` },
    robots: { index: false, follow: false },
    formatDetection: { telephone: false },
  }
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbfdfb' },
    { media: '(prefers-color-scheme: dark)', color: '#0b130e' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-PH">
      <body>{children}</body>
    </html>
  )
}
