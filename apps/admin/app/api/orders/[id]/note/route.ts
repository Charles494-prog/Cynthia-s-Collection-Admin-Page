import { getDb } from '@store/core/db'
import { json, readJson } from '@store/core/http'
import { saveHostNote } from '@store/core/orders-admin'
import { noteSchema } from '@store/core/validation'
import { hostAction } from '@/lib/auth'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostAction(request, async () => {
    await saveHostNote(getDb(), (await params).id, noteSchema.parse(await readJson(request)))
    return json({ ok: true })
  })
}
