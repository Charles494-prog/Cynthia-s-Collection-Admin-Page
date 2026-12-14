import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="message-page">
      <h1>This page does not exist</h1>
      <p>The order or product may have been cleared or deleted.</p>
      <Link href="/orders" className="btn">
        Go to orders
      </Link>
    </main>
  )
}
