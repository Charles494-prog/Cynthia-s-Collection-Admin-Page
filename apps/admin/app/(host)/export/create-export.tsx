'use client'

import { CircleAlert, FileSpreadsheet } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { send } from '@store/core/ui/send'

export function CreateExport({ from, to, count }: { from: string; to: string; count: number }) {
  const router = useRouter()
  const [problem, setProblem] = useState<string | null>(null)
  const [pending, start] = useTransition()
  return (
    <>
      <button
        type="button"
        className="btn"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const result = await send('/api/exports', { body: { from, to } })
            setProblem(result.ok ? null : result.message)
            router.refresh()
          })
        }
      >
        {pending ? <span className="spinner" aria-hidden /> : <FileSpreadsheet size={20} aria-hidden />}
        Create Excel file with {count} {count === 1 ? 'order' : 'orders'}
      </button>
      {problem && (
        <div className="notice notice-danger" role="alert">
          <CircleAlert size={20} aria-hidden />
          <div>{problem}</div>
        </div>
      )}
    </>
  )
}
