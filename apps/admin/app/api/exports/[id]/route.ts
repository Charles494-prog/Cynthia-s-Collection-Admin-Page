import { getDb } from '@store/core/db'
import { discardExport } from '@store/core/exports'
import { json } from '@store/core/http'
import { hostAction } from '@/lib/auth'

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostAction(request, async () => {
    await discardExport(getDb(), (await params).id)
    return json({ ok: true })
  })
}
