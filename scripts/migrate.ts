import { migrate } from '../packages/core/src/db.ts'
import { openDatabase, enableWal } from './database.ts'

const database = openDatabase('--yes')
await enableWal(database)
const applied = await migrate(database.db)
console.log(applied.length ? `Database updated: ${applied.join(', ')}` : 'Database is already up to date.')
database.db.close()
