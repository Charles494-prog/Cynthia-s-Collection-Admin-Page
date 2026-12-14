import { STATUS_LABELS, type OrderStatus } from '@store/core/status'

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge is-${status}`}>{STATUS_LABELS[status]}</span>
}
