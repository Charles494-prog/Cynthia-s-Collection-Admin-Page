import { getDb } from '@store/core/db'
import { clearExport } from '@store/core/exports'
import { json, readJson } from '@store/core/http'
import { clearExportSchema } from '@store/core/validation'
import { hostAction } from '@/lib/auth'

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostAction(request, async () => {
    clearExportSchema.parse(await readJson(request))
    return json(await clearExport(getDb(), (await params).id))
  })
}
