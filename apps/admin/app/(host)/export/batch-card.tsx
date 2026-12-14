'use client'

import { CircleAlert, CircleCheck, Download } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { formatDate, formatDateTime, manilaDayStart } from '@store/core/dates'
import type { ErrorBody } from '@store/core/errors'
import type { clearExport, ExportBatch } from '@store/core/exports'
import { formatPeso } from '@store/core/money'
import { send } from '@store/core/ui/send'
import { Dialog } from '@/components/dialog'

type ClearResult = Awaited<ReturnType<typeof clearExport>>

const INTERRUPTED = 'The download was interrupted. Nothing was deleted. Please download it again.'

export function BatchCard({ batch }: { batch: ExportBatch }) {
  const router = useRouter()
  const [busy, setBusy] = useState<'download' | 'clear' | 'discard' | null>(null)
  const [downloaded, setDownloaded] = useState(batch.downloadedAt !== null)
  const [saved, setSaved] = useState(false)
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [result, setResult] = useState<ClearResult | null>(null)
  const inFlight = useRef(false)
  const orders = `${batch.orderCount} ${batch.orderCount === 1 ? 'order' : 'orders'}`

  async function download() {
    setBusy('download')
    setProblem(null)
    try {
      const response = await fetch(`/api/exports/${batch.id}/file`)
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as ErrorBody | null
        setProblem(body?.error.message ?? INTERRUPTED)
        return
      }
      const file = await response.blob()
      const name = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'orders.xlsx'
      const recorded = await send(`/api/exports/${batch.id}/downloaded`, { body: { bytes: file.size } })
      if (!recorded.ok) {
        setProblem(recorded.status === 0 ? INTERRUPTED : recorded.message)
        return
      }
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      setDownloaded(true)
    } catch {
      setProblem(INTERRUPTED)
    } finally {
      setBusy(null)
    }
  }

  async function clear() {
    if (inFlight.current) return
    inFlight.current = true
    setBusy('clear')
    setProblem(null)
    const response = await send<ClearResult>(`/api/exports/${batch.id}/clear`, { body: { confirmedSaved: saved } })
    inFlight.current = false
    setBusy(null)
    setAsking(false)
    if (response.ok) setResult(response.data)
    else setProblem(response.message)
  }

  async function discard() {
    setBusy('discard')
    const response = await send(`/api/exports/${batch.id}`, { method: 'DELETE' })
    setBusy(null)
    if (response.ok) router.refresh()
    else setProblem(response.message)
  }

  if (result) {
    const { clearedCount, clearedCentavos } = result.batch
    return (
      <div className="panel" role="status">
        <div className="notice notice-good">
          <CircleCheck size={22} aria-hidden />
          <div>
            <strong>
              {result.alreadyCleared
                ? 'This export was already cleared.'
                : `${clearedCount} ${clearedCount === 1 ? 'order' : 'orders'} cleared, ${formatPeso(clearedCentavos)} in total.`}
            </strong>
            <p>Your Excel file is now the only full record. Products and stock did not change.</p>
          </div>
        </div>
        {result.changedCodes.length > 0 && (
          <div className="notice notice-warn">
            <CircleAlert size={20} aria-hidden />
            <div>
              <strong>Kept: {result.changedCodes.join(', ')}.</strong> Changed after the file was made, so nothing was deleted there. Export again to include the
              latest details.
            </div>
          </div>
        )}
        <button type="button" className="btn btn-quiet btn-small" onClick={() => router.refresh()}>
          Done
        </button>
      </div>
    )
  }

  return (
    <div className="panel batch">
      <div className="batch-head">
        <div>
          <h3>
            {orders}, {formatPeso(batch.totalCentavos)}
          </h3>
          <p className="hint">
            {formatDate(manilaDayStart(batch.fromDay) ?? 0)} to {formatDate(manilaDayStart(batch.toDay) ?? 0)}. Made {formatDateTime(batch.createdAt)}.
          </p>
        </div>
        <button type="button" className={downloaded ? 'btn btn-quiet' : 'btn'} onClick={download} disabled={busy !== null}>
          {busy === 'download' ? <span className="spinner" aria-hidden /> : <Download size={20} aria-hidden />}
          {downloaded ? 'Download again' : 'Download Excel file'}
        </button>
      </div>
      <label className={downloaded ? 'check' : 'check is-off'}>
        <input type="checkbox" checked={saved} disabled={!downloaded} onChange={(event) => setSaved(event.target.checked)} />
        <span>
          <strong>I opened the file and it is saved</strong>
          <span className="hint">{downloaded ? 'Check that the orders and totals look right first.' : 'Download the file first.'}</span>
        </span>
      </label>
      {problem && (
        <div className="notice notice-danger" role="alert">
          <CircleAlert size={20} aria-hidden />
          <div>{problem}</div>
        </div>
      )}
      <div className="form-actions">
        <button type="button" className="btn btn-danger" disabled={!saved || busy !== null} onClick={() => setAsking(true)}>
          Clear these orders
        </button>
        <button type="button" className="btn btn-text" disabled={busy !== null} onClick={discard}>
          Remove file, keep orders
        </button>
      </div>
      {asking && (
        <Dialog title={`Delete ${orders} for good?`} onClose={() => setAsking(false)}>
          <p>
            The orders in this file, worth {formatPeso(batch.totalCentavos)}, are deleted from the website with their customer and payment details. Your Excel file
            will be the only record.
          </p>
          <p>Products, stock and unfinished orders are not touched. This cannot be undone.</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-quiet" onClick={() => setAsking(false)}>
              Keep them
            </button>
            <button type="button" className="btn btn-danger" onClick={clear} disabled={busy !== null}>
              {busy === 'clear' && <span className="spinner" aria-hidden />}
              Delete {orders}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
