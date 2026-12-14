import { getDb } from '@store/core/db'
import { AppError } from '@store/core/errors'
import { json } from '@store/core/http'
import { MAX_UPLOAD_BYTES, saveImage } from '@store/core/images'
import { hostAction } from '@/lib/auth'

export async function POST(request: Request) {
  return hostAction(request, async () => {
    if (Number(request.headers.get('content-length') ?? Infinity) > MAX_UPLOAD_BYTES + 8192) {
      throw new AppError('bad_image', 'That photo is larger than 4 MB. Choose a smaller one.', 413)
    }
    const form = await request.formData().catch(() => null)
    const file = form?.get('file')
    const purpose = form?.get('purpose')
    if (!(file instanceof File) || (purpose !== 'product' && purpose !== 'qr')) {
      throw new AppError('bad_image', 'Choose a photo first.')
    }
    const id = await saveImage(getDb(), Buffer.from(await file.arrayBuffer()), purpose)
    return json({ id }, { status: 201 })
  })
}
