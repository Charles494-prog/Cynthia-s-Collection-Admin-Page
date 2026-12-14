import { getDb } from '@store/core/db'
import { createExport } from '@store/core/exports'
import { json, readJson } from '@store/core/http'
import { exportRangeSchema } from '@store/core/validation'
import { hostAction } from '@/lib/auth'

export async function POST(request: Request) {
  return hostAction(request, async () =>
    json(await createExport(getDb(), exportRangeSchema.parse(await readJson(request))), { status: 201 }),
  )
}
