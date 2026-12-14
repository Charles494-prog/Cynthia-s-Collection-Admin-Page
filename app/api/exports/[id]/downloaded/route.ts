import { z } from 'zod'
import { getDb } from '@store/core/db'
import { AppError } from '@store/core/errors'
import { markDownloaded, readExportFile } from '@store/core/exports'
import { json, readJson } from '@store/core/http'
import { hostAction } from '@/lib/auth'

const schema = z.object({ bytes: z.number().int().min(1) })

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostAction(request, async () => {
    const { id } = await params
    const { bytes } = schema.parse(await readJson(request))
    const file = await readExportFile(getDb(), id)
    if (file.bytes.length !== bytes) {
      throw new AppError('incomplete', 'The download was not complete. Nothing was deleted. Please download it again.', 409)
    }
    await markDownloaded(getDb(), id)
    return json({ ok: true })
  })
}
