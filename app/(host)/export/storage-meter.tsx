'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { send } from '@store/core/ui/send'
import { FieldError } from '@/components/field'

const MB = 1024 * 1024

function size(bytes: number): string {
  return bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MB).toFixed(1)} MB`
}

export function StorageMeter({ bytes, estimated, limitMb }: { bytes: number; estimated: boolean; limitMb: number | null }) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(limitMb ? String(limitMb) : '')
  const [error, setError] = useState<string>()
  const share = limitMb ? bytes / (limitMb * MB) : null
  const level = share === null || share < 0.7 ? 'fine' : share < 0.9 ? 'high' : 'full'

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const result = await send('/api/settings/storage', { method: 'PUT', body: { limitMb: value.trim() } })
    if (!result.ok) {
      setError(result.fields.limitMb ?? result.message)
      return
    }
    setError(undefined)
    setEditing(false)
    router.refresh()
  }

  return (
    <section className={`storage is-${level}`} aria-label="Database storage">
      <div className="storage-head">
        <p>
          <strong>
            {estimated && 'About '}
            {size(bytes)}
          </strong>{' '}
          {limitMb ? `used of your ${limitMb.toLocaleString('en-PH')} MB limit` : 'of storage used'}
        </p>
        {!editing && (
          <button type="button" className="btn btn-text btn-small" onClick={() => setEditing(true)}>
            {limitMb ? 'Change limit' : 'Set a limit'}
          </button>
        )}
      </div>
      {share !== null && (
        <div className="meter" role="meter" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(share * 100))}>
          <span style={{ width: `${Math.min(100, Math.max(1.5, share * 100))}%` }} />
        </div>
      )}
      {level === 'high' && <p>Your database is getting full. This is a good time to export and clear older orders.</p>}
      {level === 'full' && <p>Your database is almost full. Export and clear older orders soon, so new orders can still come in.</p>}
      {editing && (
        <form className="storage-form" onSubmit={save} noValidate>
          <div className="field">
            <label htmlFor="limitMb">Storage limit in MB</label>
            <input
              id="limitMb"
              className="input"
              inputMode="numeric"
              maxLength={7}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={!!error}
              aria-describedby="limit-hint"
            />
            <FieldError id="limit-error" message={error} />
            <p className="hint" id="limit-hint">
              Copy the storage limit of your plan from your Turso account. You get a reminder here at 70 percent.
            </p>
          </div>
          <div className="save-row">
            <button type="submit" className="btn btn-small">
              Save limit
            </button>
            <button type="button" className="btn btn-text btn-small" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
