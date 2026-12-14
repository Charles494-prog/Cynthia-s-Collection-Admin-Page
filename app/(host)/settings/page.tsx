import type { Metadata } from 'next'
import { getDb } from '@store/core/db'
import { getLinks, getSettings } from '@store/core/settings'
import { requireAdmin } from '@/lib/auth'
import { DeliverySettings } from './delivery-settings'
import { LinkSettings } from './link-settings'
import { PaymentSettings } from './payment-settings'
import { StoreSettings } from './store-settings'

export const metadata: Metadata = { title: 'Settings' }

export default async function SettingsPage() {
  await requireAdmin()
  const db = getDb()
  const [settings, links] = await Promise.all([getSettings(db), getLinks(db)])
  return (
    <>
      <h1 className="solo-title">Settings</h1>
      <nav className="filters" aria-label="Settings sections">
        <a href="#payment">Payment</a>
        <a href="#links">Contact links</a>
        <a href="#delivery">Delivery</a>
        <a href="#store">Store and front page</a>
      </nav>
      <div className="settings">
        <PaymentSettings settings={settings} />
        <LinkSettings links={links} />
        <DeliverySettings settings={settings} />
        <StoreSettings settings={settings} />
      </div>
    </>
  )
}
