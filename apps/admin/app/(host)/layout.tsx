import { ExternalLink } from 'lucide-react'
import { getDb } from '@store/core/db'
import { countChecking } from '@store/core/orders-admin'
import { getSettings } from '@store/core/settings'
import { HostNav } from '@/components/host-nav'
import { LeafMark } from '@/components/leaf-mark'
import { SignOut } from '@/components/sign-out'
import { requireAdmin } from '@/lib/auth'

export default async function HostLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin()
  const db = getDb()
  const [{ storeName }, checking] = await Promise.all([getSettings(db), countChecking(db)])
  const shop = process.env.SHOP_URL
  return (
    <div className="host">
      <a href="#main" className="btn skip">
        Skip to content
      </a>
      <header className="side">
        <p className="side-name">
          <LeafMark size={28} />
          <span>{storeName}</span>
        </p>
        <HostNav checking={checking} />
        <div className="side-end">
          {shop && (
            <a href={shop} target="_blank" rel="noopener noreferrer" className="side-link">
              <ExternalLink size={19} aria-hidden />
              <span>View shop</span>
            </a>
          )}
          <SignOut username={admin.username} />
        </div>
      </header>
      <main id="main" className="host-main">
        {children}
      </main>
    </div>
  )
}
