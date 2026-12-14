import { ChevronLeft, CircleAlert } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { formatDateTime } from '@store/core/dates'
import { getDb } from '@store/core/db'
import { formatPeso } from '@store/core/money'
import { getOrder, ordersSharingReference } from '@store/core/orders-admin'
import { STATUS_LABELS } from '@store/core/status'
import { CopyButton } from '@store/core/ui/copy-button'
import { formatMobile } from '@store/core/validation'
import { StatusBadge } from '@/components/status-badge'
import { requireAdmin } from '@/lib/auth'
import { HostNote } from './host-note'
import { StatusActions } from './status-actions'

export const metadata: Metadata = { title: 'Order' }

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  const db = getDb()
  const [order, sharing] = await Promise.all([getOrder(db, id), ordersSharingReference(db, id)])
  if (!order) notFound()
  const latest = order.submissions.at(-1)
  const earlier = order.submissions.slice(0, -1).reverse()
  const shown = latest?.kind === 'gcash' ? formatMobile(latest.value) : latest?.value
  const shop = process.env.SHOP_URL?.replace(/\/$/, '')

  return (
    <>
      <Link href="/orders" className="back">
        <ChevronLeft size={20} aria-hidden />
        Orders
      </Link>
      <div className="title-row order-title">
        <div>
          <h1>Order {order.code}</h1>
          <p className="hint">Placed {formatDateTime(order.createdAt)}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <div className="order-layout">
        <div className="stack-large">
          <section className="panel compare" aria-labelledby="payment-title">
            <h2 id="payment-title">Payment to match</h2>
            <dl>
              <div>
                <dt>Amount</dt>
                <dd>{formatPeso(order.totalCentavos)}</dd>
              </div>
              <div>
                <dt>{latest ? (latest.kind === 'gcash' ? 'GCash number' : 'Reference number') : 'Payment details'}</dt>
                <dd className={latest ? '' : 'is-empty'}>{shown ?? 'Not sent yet'}</dd>
                {latest && <CopyButton value={latest.value} label="Copy" />}
              </div>
            </dl>
            {latest && <p className="hint">Sent {formatDateTime(latest.createdAt)}</p>}
            {sharing.length > 0 && (
              <div className="notice notice-warn">
                <CircleAlert size={20} aria-hidden />
                <div>
                  <strong>This reference number was used more than once.</strong> Also on{' '}
                  {sharing.map((other, index) => (
                    <span key={other.id}>
                      {index > 0 && ', '}
                      <Link href={`/orders/${other.id}`}>{other.code}</Link>
                    </span>
                  ))}
                  . One payment should pay for one order.
                </div>
              </div>
            )}
            {order.reason && (
              <div className="notice">
                <div>
                  <strong>Message shown to the customer</strong>
                  <p className="pre">{order.reason}</p>
                </div>
              </div>
            )}
            <StatusActions
              orderId={order.id}
              code={order.code}
              status={order.status}
              version={order.version}
              total={formatPeso(order.totalCentavos)}
              payment={latest ? { label: latest.kind === 'gcash' ? 'GCash number' : 'Reference number', value: shown ?? '' } : null}
            />
            {earlier.length > 0 && (
              <details>
                <summary>Earlier payment details ({earlier.length})</summary>
                <ul className="plain-list">
                  {earlier.map((entry) => (
                    <li key={entry.id}>
                      <strong>{entry.kind === 'gcash' ? formatMobile(entry.value) : entry.value}</strong>
                      <span className="hint">
                        {formatDateTime(entry.createdAt)}
                        {entry.reason && `. Not found: ${entry.reason}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>

          <section aria-labelledby="items-title">
            <h2 id="items-title">Items</h2>
            <ul className="item-list">
              {order.items.map((item) => (
                <li key={item.productId}>
                  <span className="item-qty">{item.qty}</span>
                  <span>
                    <strong>{item.name}</strong>
                    <span className="hint">
                      {formatPeso(item.priceCentavos)} per {item.unit}
                    </span>
                  </span>
                  <span>{formatPeso(item.lineTotalCentavos)}</span>
                </li>
              ))}
            </ul>
            <dl className="totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatPeso(order.subtotalCentavos)}</dd>
              </div>
              <div>
                <dt>Delivery</dt>
                <dd>{order.method === 'pickup' ? 'Pickup' : order.deliveryFeeCentavos ? formatPeso(order.deliveryFeeCentavos) : 'Free'}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{formatPeso(order.totalCentavos)}</dd>
              </div>
            </dl>
          </section>
        </div>

        <div className="stack-large">
          <section aria-labelledby="customer-title">
            <h2 id="customer-title">Customer</h2>
            <dl className="facts">
              <div>
                <dt>Name</dt>
                <dd>{order.customerName}</dd>
              </div>
              <div>
                <dt>Mobile</dt>
                <dd>
                  <a href={`tel:+63${order.mobile.slice(1)}`}>{formatMobile(order.mobile)}</a>
                </dd>
              </div>
              <div>
                <dt>{order.method === 'delivery' ? 'Deliver to' : 'Getting it by'}</dt>
                <dd className="pre">{order.method === 'delivery' ? order.address : 'Pickup'}</dd>
              </div>
              {order.note && (
                <div>
                  <dt>Note</dt>
                  <dd className="pre">{order.note}</dd>
                </div>
              )}
            </dl>
            {shop && <CopyButton value={`${shop}/order/${order.token}`} label="Copy customer’s order link" />}
          </section>
          <HostNote orderId={order.id} version={order.version} note={order.hostNote} />
          <section aria-labelledby="history-title">
            <h2 id="history-title">History</h2>
            <ol className="history">
              {order.events.map((event, index) => (
                <li key={index}>
                  <strong>{event.actor === 'customer' ? event.note : STATUS_LABELS[event.status]}</strong>
                  <span className="hint">
                    {formatDateTime(event.createdAt)}, {event.actor === 'customer' ? 'by customer' : `by ${event.actor}`}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  )
}
