import { z } from 'zod'
import { getDb } from '@store/core/db'
import { json, readJson } from '@store/core/http'
import { setProductHidden } from '@store/core/products'
import { hostAction } from '@/lib/auth'

const schema = z.object({ hidden: z.boolean() })

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostAction(request, async () => {
    const { hidden } = schema.parse(await readJson(request))
    await setProductHidden(getDb(), (await params).id, hidden)
    return json({ hidden })
  })
}
