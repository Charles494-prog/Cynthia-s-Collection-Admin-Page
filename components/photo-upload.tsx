'use client'

import { CircleAlert, ImagePlus } from 'lucide-react'
import { useId, useState } from 'react'
import { send } from '@store/core/ui/send'

type Props = {
  purpose: 'product' | 'qr'
  imageId: string | null
  label: string
  emptyText: string
  hint: string
  onChange: (imageId: string | null) => void
}

export function PhotoUpload({ purpose, imageId, label, emptyText, hint, onChange }: Props) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function upload(file: File | undefined) {
    if (!file) return
    setProblem(null)
    if (file.size > 4 * 1024 * 1024) {
      setProblem('That photo is larger than 4 MB. Choose a smaller one.')
      return
    }
    const form = new FormData()
    form.set('file', file)
    form.set('purpose', purpose)
    setBusy(true)
    const result = await send<{ id: string }>('/api/images', { form })
    setBusy(false)
    if (result.ok) onChange(result.data.id)
    else setProblem(result.message)
  }

  return (
    <div className="field">
      <span className="label">{label}</span>
      <div className={`upload is-${purpose}`}>
        <div className="upload-preview">
          {imageId ? (
            <img src={`/api/images/${imageId}`} alt={purpose === 'qr' ? 'Payment QR preview' : 'Photo preview'} />
          ) : (
            <span>
              <ImagePlus size={30} strokeWidth={1.6} aria-hidden />
              {emptyText}
            </span>
          )}
          {busy && (
            <span className="upload-busy" role="status">
              <span className="spinner" aria-hidden />
              Uploading
            </span>
          )}
        </div>
        <div className="upload-actions">
          <label className="btn btn-quiet btn-small upload-button" htmlFor={id}>
            {imageId ? 'Replace photo' : 'Choose photo'}
          </label>
          <input
            id={id}
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(event) => {
              void upload(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          {imageId && (
            <button type="button" className="btn btn-text btn-small" onClick={() => onChange(null)}>
              Remove photo
            </button>
          )}
          <p className="hint">{hint}</p>
          {problem && (
            <p className="error" role="alert">
              <CircleAlert size={17} aria-hidden />
              {problem}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
