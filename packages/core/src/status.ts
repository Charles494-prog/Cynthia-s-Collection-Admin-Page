export const ORDER_STATUSES = [
  'awaiting_payment',
  'checking',
  'payment_not_found',
  'confirmed',
  'preparing',
  'completed',
  'cancelled',
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const STATUS_LABELS: Record<OrderStatus, string> = {
  awaiting_payment: 'Waiting for payment',
  checking: 'Checking payment',
  payment_not_found: 'Payment not found',
  confirmed: 'Payment confirmed',
  preparing: 'Preparing',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const FINISHED_STATUSES = ['completed', 'cancelled'] as const satisfies readonly OrderStatus[]

const ADMIN_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  awaiting_payment: ['confirmed', 'cancelled'],
  checking: ['confirmed', 'payment_not_found', 'cancelled'],
  payment_not_found: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
}

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value)
}

export function adminNextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return ADMIN_TRANSITIONS[from]
}

export function canAdminMove(from: OrderStatus, to: OrderStatus): boolean {
  return ADMIN_TRANSITIONS[from].includes(to)
}

export function canCustomerSubmitPayment(from: OrderStatus): boolean {
  return from === 'awaiting_payment' || from === 'payment_not_found'
}

export function isFinished(status: OrderStatus): boolean {
  return (FINISHED_STATUSES as readonly OrderStatus[]).includes(status)
}
