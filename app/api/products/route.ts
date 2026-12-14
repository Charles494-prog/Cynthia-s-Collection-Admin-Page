import { getDb } from '@store/core/db'
import { json, readJson } from '@store/core/http'
import { createProduct } from '@store/core/products'
import { productSchema } from '@store/core/validation'
import { hostAction } from '@/lib/auth'

export async function POST(request: Request) {
  return hostAction(request, async () => {
    const id = await createProduct(getDb(), productSchema.parse(await readJson(request)))
    return json({ id }, { status: 201 })
  })
}
