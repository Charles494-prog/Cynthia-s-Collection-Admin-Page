import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getDb } from '@store/core/db'
import { getSettings } from '@store/core/settings'
import { LeafMark } from '@/components/leaf-mark'
import { currentAdmin } from '@/lib/auth'
import { LoginForm } from './login-form'

export const metadata: Metadata = { title: 'Sign in' }

export default async function LoginPage() {
  if (await currentAdmin()) redirect('/orders')
  const { storeName } = await getSettings(getDb())
  return (
    <main className="login">
      <div className="login-card">
        <span className="login-mark">
          <LeafMark size={40} />
        </span>
        <h1>{storeName}</h1>
        <p className="hint">Sign in to manage orders, products and settings.</p>
        <LoginForm />
      </div>
    </main>
  )
}
