import { getDb } from '@store/core/db'
import { json, readJson } from '@store/core/http'
import { deleteProduct, updateProduct } from '@store/core/products'
import { productSchema } from '@store/core/validation'
import { hostAction } from '@/lib/auth'

type Context = { params: Promise<{ id: string }> }

export async function PUT(request: Request, { params }: Context) {
  return hostAction(request, async () => {
    const { id } = await params
    await updateProduct(getDb(), id, productSchema.parse(await readJson(request)))
    return json({ id })
  })
}

export async function DELETE(request: Request, { params }: Context) {
  return hostAction(request, async () => {
    await deleteProduct(getDb(), (await params).id)
    return json({ ok: true })
  })
}
