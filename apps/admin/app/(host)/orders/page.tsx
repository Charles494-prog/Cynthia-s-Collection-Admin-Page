import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { formatDateTime } from '@store/core/dates'
import { getDb } from '@store/core/db'
import { formatPeso } from '@store/core/money'
import { listOrders, type OrderFilter } from '@store/core/orders-admin'
import { isOrderStatus, STATUS_LABELS } from '@store/core/status'
import { formatMobile } from '@store/core/validation'
import { LiveRefresh } from '@/components/live-refresh'
import { StatusBadge } from '@/components/status-badge'
import { requireAdmin } from '@/lib/auth'

export const metadata: Metadata = { title: 'Orders' }

const FILTERS: { value: OrderFilter; label: string }[] = [
  { value: 'checking', label: 'To check' },
  { value: 'awaiting_payment', label: 'Waiting' },
  { value: 'payment_not_found', label: 'Not found' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
]

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? ''

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin()
  const params = await searchParams
  const search = first(params.q).slice(0, 80)
  const asked = first(params.status)
  const status: OrderFilter = isOrderStatus(asked) ? asked : asked === 'all' || search ? 'all' : 'checking'
  const { counts, orders, page, pages } = await listOrders(getDb(), { status, search, page: Number(first(params.page)) })
  const link = (change: { status?: OrderFilter; page?: number }) => {
    const query = new URLSearchParams({ status: change.status ?? status })
    if (search) query.set('q', search)
    if (change.page && change.page > 1) query.set('page', String(change.page))
    return `/orders?${query}`
  }

  return (
    <>
      <LiveRefresh />
      <div className="title-row">
        <h1>Orders</h1>
        <form className="search" action="/orders" role="search">
          <Search size={19} aria-hidden />
          <input type="hidden" name="status" value="all" />
          <input name="q" type="search" className="input" defaultValue={search} placeholder="Order, name, mobile or reference" aria-label="Search orders" maxLength={80} />
        </form>
      </div>
      <nav className="filters" aria-label="Filter orders">
        {FILTERS.map((filter) => (
          <Link key={filter.value} href={link({ status: filter.value })} aria-current={filter.value === status ? 'page' : undefined}>
            {filter.label}
            <span>{counts[filter.value] ?? 0}</span>
          </Link>
        ))}
      </nav>

      {orders.length ? (
        <ul className="order-list">
          {orders.map((order) => (
            <li key={order.id}>
              <Link href={`/orders/${order.id}`}>
                <span className="order-main">
                  <strong>{order.customerName}</strong>
                  <span>{order.itemSummary}</span>
                </span>
                <span className="order-pay">
                  {order.payment ? (
                    <>
                      <span>{order.payment.kind === 'gcash' ? 'GCash number' : 'Reference'}</span>
                      <strong>{order.payment.kind === 'gcash' ? formatMobile(order.payment.value) : order.payment.value}</strong>
                    </>
                  ) : (
                    <span>No payment details</span>
                  )}
                </span>
                <span className="order-meta">
                  <span>{order.code}</span>
                  <span>{formatDateTime(order.createdAt)}</span>
                </span>
                <span className="order-end">
                  <strong>{formatPeso(order.totalCentavos)}</strong>
                  <StatusBadge status={order.status} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="blank">
          <h2>
            {search
              ? 'No orders match your search'
              : status === 'checking'
                ? 'No payments to check'
                : status === 'all'
                  ? 'No orders yet'
                  : `No orders under “${STATUS_LABELS[status]}”`}
          </h2>
          <p>
            {search
              ? 'Try the order number, customer name, mobile number or payment reference.'
              : status === 'checking'
                ? 'When a customer sends a GCash number or reference number, the order shows up here.'
                : 'Orders appear here as customers place them.'}
          </p>
          {status !== 'all' && (
            <Link href="/orders?status=all" className="btn btn-quiet">
              See all orders
            </Link>
          )}
        </div>
      )}

      {pages > 1 && (
        <nav className="pager" aria-label="Pages">
          {page > 1 ? (
            <Link className="btn btn-quiet btn-small" href={link({ page: page - 1 })}>
              <ChevronLeft size={18} aria-hidden />
              Newer
            </Link>
          ) : (
            <span />
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages ? (
            <Link className="btn btn-quiet btn-small" href={link({ page: page + 1 })}>
              Older
              <ChevronRight size={18} aria-hidden />
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </>
  )
}
