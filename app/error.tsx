'use client'

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="message-page">
      <h1>This page did not load</h1>
      <p>Your orders are safe. Check your connection, then try again.</p>
      <button type="button" className="btn" onClick={reset}>
        Try again
      </button>
    </main>
  )
}
