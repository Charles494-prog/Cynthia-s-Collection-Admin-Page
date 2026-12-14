'use client'

import { CircleAlert, CircleCheck } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { send } from '@store/core/ui/send'

export function useSettings(section: string) {
  const router = useRouter()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [state, setState] = useState<'idle' | 'busy' | 'saved'>('idle')
  const [problem, setProblem] = useState<string | null>(null)

  async function save(body: unknown): Promise<boolean> {
    setState('busy')
    setProblem(null)
    const result = await send(`/api/settings/${section}`, { method: 'PUT', body })
    setErrors(result.ok ? {} : result.fields)
    setState(result.ok ? 'saved' : 'idle')
    if (result.ok) router.refresh()
    else if (!Object.keys(result.fields).length) setProblem(result.message)
    return result.ok
  }

  return { errors, state, problem, save, changed: () => setState('idle') }
}

type SectionProps = {
  id: string
  title: string
  intro: string
  form: ReturnType<typeof useSettings>
  onSave: () => void
  children: React.ReactNode
}

export function SettingsSection({ id, title, intro, form, onSave, children }: SectionProps) {
  const hasErrors = Object.keys(form.errors).length > 0
  return (
    <section id={id} className="settings-section" aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`}>{title}</h2>
        <p className="hint">{intro}</p>
      </div>
      <form
        className="form"
        noValidate
        onChange={form.changed}
        onSubmit={(event) => {
          event.preventDefault()
          if (form.state !== 'busy') onSave()
        }}
      >
        {children}
        {form.problem && (
          <div className="notice notice-danger" role="alert">
            <CircleAlert size={20} aria-hidden />
            <div>{form.problem}</div>
          </div>
        )}
        <div className="save-row">
          <button type="submit" className="btn" disabled={form.state === 'busy'}>
            {form.state === 'busy' && <span className="spinner" aria-hidden />}
            Save
          </button>
          <p role="status" className={hasErrors ? 'error' : 'saved'}>
            {form.state === 'saved' ? (
              <>
                <CircleCheck size={19} aria-hidden />
                Saved. The shop is updated.
              </>
            ) : (
              hasErrors && 'Not saved yet. Fix the marked parts above.'
            )}
          </p>
        </div>
      </form>
    </section>
  )
}
