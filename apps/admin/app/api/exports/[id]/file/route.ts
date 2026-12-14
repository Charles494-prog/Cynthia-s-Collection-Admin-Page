import { getDb } from '@store/core/db'
import { readExportFile } from '@store/core/exports'
import { hostRead } from '@/lib/auth'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostRead(async () => {
    const file = await readExportFile(getDb(), (await params).id)
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': `attachment; filename="${file.name}"`,
        'x-file-size': String(file.bytes.length),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  })
}
