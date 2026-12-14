import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ'

export const newId = () => randomUUID()
export const newToken = () => randomBytes(32).toString('base64url')
export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

export function newOrderCode(): string {
  const pick = () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]
  return `${pick()}${pick()}${pick()}-${pick()}${pick()}${pick()}${pick()}`
}
