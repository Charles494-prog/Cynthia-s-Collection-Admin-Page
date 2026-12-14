'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { send } from '@store/core/ui/send'

export function HideToggle({ id, name, hidden }: { id: string; name: string; hidden: boolean }) {
  const router = useRouter()
  const [problem, setProblem] = useState<string | null>(null)
  const [pending, startRefresh] = useTransition()
  return (
    <div className="toggle-cell">
      <label className="switch">
        <input
          type="checkbox"
          role="switch"
          checked={!hidden}
          disabled={pending}
          aria-label={`Show ${name} in the shop`}
          onChange={() =>
            startRefresh(async () => {
              const result = await send(`/api/products/${id}/hidden`, { body: { hidden: !hidden } })
              setProblem(result.ok ? null : result.message)
              router.refresh()
            })
          }
        />
        <span aria-hidden />
        <em>{hidden ? 'Hidden' : 'Shown'}</em>
      </label>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </div>
  )
}
