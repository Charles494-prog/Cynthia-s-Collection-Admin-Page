import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { z } from 'zod'
import { createAdmin } from '../packages/core/src/auth.ts'
import { AppError } from '../packages/core/src/errors.ts'
import { openDatabase } from './database.ts'

let hidden = false
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk)
    done()
  },
})
const prompt = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY })

async function ask(label: string, secret = false): Promise<string> {
  process.stdout.write(label)
  hidden = secret
  const answer = await prompt.question('')
  hidden = false
  if (secret) process.stdout.write('\n')
  return answer
}

const { db } = openDatabase(null)
try {
  const username = process.env.ADMIN_USERNAME ?? (await ask('Username: '))
  const password = process.env.ADMIN_PASSWORD ?? (await ask('Password (12 or more characters, hidden while you type): ', true))
  if (!process.env.ADMIN_PASSWORD && (await ask('Type the password again: ', true)) !== password) {
    throw new AppError('mismatch', 'The two passwords do not match. Nothing was saved.')
  }
  const result = await createAdmin(db, { username, password }, { reset: process.argv.includes('--reset') })
  console.log(result.reset ? `New password saved for ${result.username}. Old sign-ins were ended.` : `Admin ${result.username} is ready.`)
} catch (error) {
  const message =
    error instanceof z.ZodError
      ? error.issues[0]?.message
      : error instanceof AppError
        ? error.message
        : 'Could not save the admin. Run "npm run db:migrate" first, then try again.'
  console.error(message)
  process.exitCode = 1
} finally {
  prompt.close()
  db.close()
}
