import { randomUUID } from 'node:crypto'
import { connect } from '../src/db.ts'
import { createOrder } from '../src/orders.ts'
import { orderSchema } from '../src/validation.ts'

const [url, productId, attempts] = process.argv.slice(2) as [string, string, string]
const db = connect(url)
const results = await Promise.all(
  Array.from({ length: Number(attempts) }, () =>
    createOrder(
      db,
      orderSchema.parse({
        idempotencyKey: randomUUID(),
        lines: [{ productId, qty: 1 }],
        expectedTotalCentavos: 10050,
        name: 'Sample Buyer',
        mobile: '09171234567',
        method: 'delivery',
        address: '1 Sample Street, Sample City',
      }),
    ).then(
      () => 'placed',
      (error: { code?: string }) => error.code ?? 'unknown',
    ),
  ),
)
console.log(JSON.stringify(results))
db.close()
