'use client'

import { FileSpreadsheet, Package, Receipt, Settings } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const ITEMS = [
  { href: '/orders', label: 'Orders', icon: Receipt },
  { href: '/products', label: 'Products', icon: Package },
  { href: '/export', label: 'Export', icon: FileSpreadsheet },
  { href: '/settings', label: 'Settings', icon: Settings },
]

export function HostNav({ checking }: { checking: number }) {
  const path = usePathname()
  return (
    <nav className="host-nav" aria-label="Main">
      {ITEMS.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="host-tab" aria-current={path.startsWith(href) ? 'page' : undefined}>
          <span className="host-tab-icon">
            <Icon size={21} strokeWidth={1.9} aria-hidden />
            {href === '/orders' && checking > 0 && <span className="host-count">{checking}</span>}
          </span>
          <span>{label}</span>
          {href === '/orders' && checking > 0 && <span className="sr-only">, {checking} to check</span>}
        </Link>
      ))}
    </nav>
  )
}
