import { getDb } from '@store/core/db'
import { AppError } from '@store/core/errors'
import { json, readJson } from '@store/core/http'
import {
  saveDeliverySettings,
  saveLinks,
  savePaymentSettings,
  saveStorageSettings,
  saveStoreSettings,
} from '@store/core/settings-admin'
import {
  deliverySettingsSchema,
  linksSettingsSchema,
  paymentSettingsSchema,
  storageSettingsSchema,
  storeSettingsSchema,
} from '@store/core/validation'
import { hostAction } from '@/lib/auth'

export async function PUT(request: Request, { params }: { params: Promise<{ section: string }> }) {
  return hostAction(request, async () => {
    const { section } = await params
    const body = await readJson(request)
    const db = getDb()
    if (section === 'store') await saveStoreSettings(db, storeSettingsSchema.parse(body))
    else if (section === 'payment') await savePaymentSettings(db, paymentSettingsSchema.parse(body))
    else if (section === 'delivery') await saveDeliverySettings(db, deliverySettingsSchema.parse(body))
    else if (section === 'links') await saveLinks(db, linksSettingsSchema.parse(body))
    else if (section === 'storage') await saveStorageSettings(db, storageSettingsSchema.parse(body))
    else throw new AppError('not_found', 'Those settings do not exist.', 404)
    return json({ ok: true })
  })
}
