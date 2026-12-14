'use client'

import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { send } from '@store/core/ui/send'

export function SignOut({ username }: { username: string }) {
  const [failed, setFailed] = useState(false)
  async function leave() {
    const result = await send('/api/logout')
    if (result.ok) window.location.assign('/login')
    else setFailed(true)
  }
  return (
    <button type="button" className="side-link" onClick={leave} title={`Signed in as ${username}`}>
      <LogOut size={19} aria-hidden />
      <span>{failed ? 'Try again' : 'Sign out'}</span>
    </button>
  )
}
