import { CircleAlert } from 'lucide-react'

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p className="error" id={id}>
      <CircleAlert size={17} aria-hidden />
      {message}
    </p>
  ) : null
}
