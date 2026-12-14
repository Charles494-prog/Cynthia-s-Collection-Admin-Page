'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { send } from '@store/core/ui/send'

export function HostNote({ orderId, version, note }: { orderId: string; version: number; note: string }) {
  const router = useRouter()
  const [value, setValue] = useState(note)
  const [message, setMessage] = useState<{ good: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    const result = await send(`/api/orders/${orderId}/note`, { body: { version, note: value } })
    setBusy(false)
    setMessage(result.ok ? { good: true, text: 'Note saved.' } : { good: false, text: result.message })
    if (result.ok) router.refresh()
  }

  return (
    <form className="stack-small" onSubmit={save}>
      <div className="field">
        <label htmlFor="host-note" className="section-label">
          Private note
        </label>
        <textarea
          id="host-note"
          className="input"
          rows={2}
          maxLength={1000}
          value={value}
          placeholder="Only you can see this"
          onChange={(event) => {
            setValue(event.target.value)
            setMessage(null)
          }}
        />
      </div>
      <div className="save-row">
        <button type="submit" className="btn btn-quiet btn-small" disabled={busy || value === note}>
          Save note
        </button>
        <p role="status" className={message?.good ? 'saved' : 'error'}>
          {message?.text}
        </p>
      </div>
    </form>
  )
}
