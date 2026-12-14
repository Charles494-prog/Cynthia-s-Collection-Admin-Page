'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'

export function RangeForm({ from, to }: { from: string; to: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  function change(next: { from?: string; to?: string }) {
    const range = { from, to, ...next }
    if (range.from && range.to) start(() => router.replace(`/export?${new URLSearchParams(range)}`, { scroll: false }))
  }
  return (
    <div className="field-row is-two range" aria-busy={pending}>
      <div className="field">
        <label htmlFor="from">Orders placed from</label>
        <input id="from" type="date" className="input" value={from} onChange={(event) => change({ from: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="to">Up to</label>
        <input id="to" type="date" className="input" value={to} onChange={(event) => change({ to: event.target.value })} />
      </div>
    </div>
  )
}
