import type { Metadata } from 'next'
import { formatDate, manilaDay, manilaDayStart } from '@store/core/dates'
import { getDb } from '@store/core/db'
import { listExports, previewExport } from '@store/core/exports'
import { formatPeso } from '@store/core/money'
import { getSettings } from '@store/core/settings'
import { storageUsed } from '@store/core/settings-admin'
import { requireAdmin } from '@/lib/auth'
import { BatchCard } from './batch-card'
import { CreateExport } from './create-export'
import { RangeForm } from './range-form'
import { StorageMeter } from './storage-meter'

export const metadata: Metadata = { title: 'Export and clear' }

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? ''

export default async function ExportPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin()
  const params = await searchParams
  const today = manilaDay(new Date().getTime())
  const from = manilaDayStart(first(params.from)) === null ? `${today.slice(0, 7)}-01` : first(params.from)
  const to = manilaDayStart(first(params.to)) === null ? today : first(params.to)
  const valid = from <= to
  const db = getDb()
  const [settings, storage, batches, preview] = await Promise.all([
    getSettings(db),
    storageUsed(db),
    listExports(db),
    valid ? previewExport(db, { from, to }) : null,
  ])
  const count = preview ? preview.completed + preview.cancelled : 0
  const open = batches.filter((batch) => batch.clearedAt === null)
  const done = batches.filter((batch) => batch.clearedAt !== null)

  return (
    <>
      <div className="solo-title">
        <h1>Export and clear</h1>
        <p className="lead">Save finished orders to an Excel file on your own device, then clear them here to free up space.</p>
      </div>

      <StorageMeter bytes={storage.bytes} estimated={storage.estimated} limitMb={settings.storageLimitMb} />

      <section className="export-step" aria-labelledby="step-choose">
        <h2 id="step-choose">1. Create the Excel file</h2>
        <p className="hint">
          Only Completed and Cancelled orders are included. Orders that are waiting for payment, being checked, confirmed or preparing always stay here.
        </p>
        <RangeForm from={from} to={to} />
        {!valid && (
          <p className="error" role="alert">
            The first date must be before the last date.
          </p>
        )}
        {preview && (
          <>
            <dl className="export-facts">
              <div>
                <dt>Completed</dt>
                <dd>
                  {preview.completed} <span>{formatPeso(preview.completedCentavos)}</span>
                </dd>
              </div>
              <div>
                <dt>Cancelled</dt>
                <dd>
                  {preview.cancelled} <span>{formatPeso(preview.cancelledCentavos)}</span>
                </dd>
              </div>
              <div>
                <dt>Staying here</dt>
                <dd>
                  {preview.open} <span>not finished</span>
                </dd>
              </div>
            </dl>
            {count > 0 ? (
              <CreateExport from={from} to={to} count={count} />
            ) : (
              <div className="notice">
                <div>
                  <strong>Nothing to export in these dates.</strong>{' '}
                  {preview.open > 0 ? 'The orders here are not finished yet.' : 'Choose different dates.'}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <section className="export-step" aria-labelledby="step-clear">
        <h2 id="step-clear">2. Download, check, then clear</h2>
        {open.length ? (
          <div className="stack-large">
            {open.map((batch) => (
              <BatchCard key={batch.id} batch={batch} />
            ))}
          </div>
        ) : (
          <p className="hint">Files you create show up here. Nothing is deleted until you clear it yourself.</p>
        )}
      </section>

      <section className="export-step" aria-labelledby="past">
        <h2 id="past">Cleared before</h2>
        {done.length ? (
          <ul className="plain-list past">
            {done.map((batch) => (
              <li key={batch.id}>
                <strong>
                  {batch.clearedCount} {batch.clearedCount === 1 ? 'order' : 'orders'}, {formatPeso(batch.clearedCentavos)}
                </strong>
                <span className="hint">
                  Cleared {formatDate(batch.clearedAt ?? batch.createdAt)}. Orders from {formatDate(manilaDayStart(batch.fromDay) ?? 0)} to{' '}
                  {formatDate(manilaDayStart(batch.toDay) ?? 0)}.
                  {batch.keptCount > 0 && ` ${batch.keptCount} kept because ${batch.keptCount === 1 ? 'it' : 'they'} changed.`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">Nothing has been cleared yet.</p>
        )}
      </section>
    </>
  )
}
