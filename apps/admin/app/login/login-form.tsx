'use client'

import { CircleAlert, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { send } from '@store/core/ui/send'

export function LoginForm() {
  const [busy, setBusy] = useState(false)
  const [shown, setShown] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setProblem(null)
    const result = await send('/api/login', { body: { username: form.get('username'), password: form.get('password') } })
    if (result.ok) {
      window.location.assign('/orders')
      return
    }
    setProblem(result.message)
    setBusy(false)
  }

  return (
    <form onSubmit={submit} className="stack" noValidate>
      <div className="field">
        <label htmlFor="username">Username</label>
        <input id="username" name="username" className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={60} />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <div className="password">
          <input id="password" name="password" className="input" type={shown ? 'text' : 'password'} autoComplete="current-password" maxLength={200} />
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? 'Hide password' : 'Show password'}>
            {shown ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
          </button>
        </div>
      </div>
      {problem && (
        <div className="notice notice-danger" role="alert">
          <CircleAlert size={20} aria-hidden />
          <div>{problem}</div>
        </div>
      )}
      <button type="submit" className="btn btn-wide" disabled={busy}>
        {busy && <span className="spinner" aria-hidden />}
        {busy ? 'Signing in' : 'Sign in'}
      </button>
    </form>
  )
}
