'use client'

import { Check, CircleAlert } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { adminNextStatuses, type OrderStatus } from '@store/core/status'
import { send } from '@store/core/ui/send'
import { Dialog } from '@/components/dialog'
import { FieldError } from '@/components/field'

type Props = {
  orderId: string
  code: string
  status: OrderStatus
  version: number
  total: string
  payment: { label: string; value: string } | null
}

const BUTTONS: Partial<Record<OrderStatus, { text: string; style: string }>> = {
  confirmed: { text: 'Confirm payment', style: 'btn' },
  payment_not_found: { text: 'Payment not found', style: 'btn btn-quiet' },
  preparing: { text: 'Start preparing', style: 'btn' },
  completed: { text: 'Mark completed', style: 'btn' },
  cancelled: { text: 'Cancel order', style: 'btn btn-text is-danger' },
}

const NOT_FOUND_REASON = 'We could not find this payment in our account. Please check the number on your receipt and send it again.'

export function StatusActions({ orderId, code, status, version, total, payment }: Props) {
  const router = useRouter()
  const [target, setTarget] = useState<OrderStatus | null>(null)
  const [reason, setReason] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [refreshing, startRefresh] = useTransition()
  const inFlight = useRef(false)
  const next = adminNextStatuses(status)
  if (!next.length) return <p className="hint">This order is finished. It can be exported and cleared from the Export page.</p>

  function open(to: OrderStatus) {
    setReason(to === 'payment_not_found' ? NOT_FOUND_REASON : '')
    setFieldError(undefined)
    setProblem(null)
    setTarget(to)
  }

  async function apply() {
    if (!target || inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setProblem(null)
    const result = await send(`/api/orders/${orderId}/status`, { body: { to: target, version, reason } })
    inFlight.current = false
    setBusy(false)
    if (result.ok) {
      setTarget(null)
      startRefresh(() => router.refresh())
    } else if (result.fields.reason) setFieldError(result.fields.reason)
    else setProblem(result.message)
  }

  const reasonField = (
    <div className="field">
      <label htmlFor="reason">Reason, shown to the customer</label>
      <textarea
        id="reason"
        className="input"
        rows={3}
        maxLength={300}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        aria-invalid={!!fieldError}
        aria-describedby={fieldError ? 'reason-error' : undefined}
      />
      <FieldError id="reason-error" message={fieldError} />
    </div>
  )

  const copy: Partial<Record<OrderStatus, { title: string; body: React.ReactNode; action: string; danger?: boolean }>> = {
    confirmed: {
      title: 'Is the payment in your account?',
      body: (
        <>
          <p>Open your bank or GCash app and look for this payment before you confirm. This website cannot check it for you.</p>
          <dl className="check-facts">
            <div>
              <dt>Amount</dt>
              <dd>{total}</dd>
            </div>
            <div>
              <dt>{payment?.label ?? 'Payment details'}</dt>
              <dd>{payment?.value ?? 'None sent on the website'}</dd>
            </div>
          </dl>
        </>
      ),
      action: 'Yes, payment received',
    },
    payment_not_found: {
      title: 'Payment not found?',
      body: (
        <>
          <p>The customer will see your reason and can send their details again.</p>
          {reasonField}
        </>
      ),
      action: 'Tell the customer',
    },
    preparing: { title: 'Start preparing this order?', body: <p>The customer will see that order {code} is being packed.</p>, action: 'Start preparing' },
    completed: {
      title: 'Is this order finished?',
      body: <p>Do this after the customer has received order {code}. You cannot change it afterwards.</p>,
      action: 'Mark completed',
    },
    cancelled: {
      title: `Cancel order ${code}?`,
      body: (
        <>
          <p>
            The items go back to your stock. This cannot be undone.
            {(status === 'confirmed' || status === 'preparing') && ' The customer has already paid, so please send their refund yourself.'}
          </p>
          {reasonField}
        </>
      ),
      action: 'Cancel order',
      danger: true,
    },
  }
  const shown = target ? copy[target] : undefined

  return (
    <div className="actions">
      {next.map((to) => {
        const button = BUTTONS[to]
        return (
          button && (
            <button key={to} type="button" className={button.style} onClick={() => open(to)} disabled={refreshing}>
              {to === 'confirmed' && <Check size={20} aria-hidden />}
              {button.text}
            </button>
          )
        )
      })}
      {shown && (
        <Dialog title={shown.title} onClose={() => setTarget(null)}>
          {shown.body}
          {problem && (
            <div className="notice notice-danger" role="alert">
              <CircleAlert size={20} aria-hidden />
              <div>{problem}</div>
            </div>
          )}
          <div className="dialog-actions">
            <button type="button" className="btn btn-quiet" onClick={() => setTarget(null)}>
              Go back
            </button>
            <button type="button" className={shown.danger ? 'btn btn-danger' : 'btn'} onClick={apply} disabled={busy}>
              {busy && <span className="spinner" aria-hidden />}
              {shown.action}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
