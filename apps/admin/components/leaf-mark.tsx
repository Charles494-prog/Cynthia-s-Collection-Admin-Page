export function LeafMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true">
      <path d="M56 6C27 6 10 20 10 40c0 5 1 10 3 15 3-18 14-30 31-37-13 10-22 21-25 40 22 3 41-14 37-52Z" />
    </svg>
  )
}
