import { getDb } from '@store/core/db'
import { json, readJson } from '@store/core/http'
import { changeOrderStatus } from '@store/core/orders-admin'
import { statusChangeSchema } from '@store/core/validation'
import { hostAction } from '@/lib/auth'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostAction(request, async (admin) => {
    const change = statusChangeSchema.parse(await readJson(request))
    return json(await changeOrderStatus(getDb(), (await params).id, change, admin.username))
  })
}
