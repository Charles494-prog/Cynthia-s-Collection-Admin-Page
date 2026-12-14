import { getDb } from '@store/core/db'
import { AppError } from '@store/core/errors'
import { readImage } from '@store/core/images'
import { hostRead } from '@/lib/auth'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return hostRead(async () => {
    const image = await readImage(getDb(), (await params).id)
    if (!image) throw new AppError('not_found', 'This photo no longer exists.', 404)
    return new Response(new Uint8Array(image.bytes), {
      headers: {
        'content-type': image.mime,
        'cache-control': 'private, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    })
  })
}
