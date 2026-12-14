import { copyFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { migrate } from '../packages/core/src/db.ts'
import { openDatabase, enableWal } from './database.ts'
import { root } from './env.mjs'
import { seedSamples } from './sample-data.ts'

const env = path.join(root, '.env')
if (!existsSync(env)) {
  copyFileSync(path.join(root, '.env.example'), env)
  console.log('Created .env with local settings.')
}
const database = openDatabase('--yes')
if (!database.local) {
  console.error('Setup is only for a local database. Use db:migrate for the live one.')
  process.exit(1)
}
await enableWal(database)
await migrate(database.db)
await seedSamples(database.db)
database.db.close()
console.log('Ready. Next: npm run admin:create')
