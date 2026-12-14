'use client'

import { CircleAlert } from 'lucide-react'
import { useState } from 'react'
import type { Settings } from '@store/core/settings'
import { FieldError } from '@/components/field'
import { PhotoUpload } from '@/components/photo-upload'
import { SettingsSection, useSettings } from './settings-section'

export function PaymentSettings({ settings }: { settings: Settings }) {
  const form = useSettings('payment')
  const [imageId, setImageId] = useState(settings.qrImageId)
  const [accountName, setAccountName] = useState(settings.accountName)
  const [instructions, setInstructions] = useState(settings.instructions)
  const unsaved = imageId !== settings.qrImageId
  const sample = settings.qrIsSample && !unsaved

  return (
    <SettingsSection
      id="payment"
      title="InstaPay payment"
      intro="Customers see this after they place an order."
      form={form}
      onSave={() => void form.save({ imageId, accountName, instructions })}
    >
      {sample && (
        <div className="notice notice-warn">
          <CircleAlert size={20} aria-hidden />
          <div>
            <strong>This is a sample QR.</strong> Replace it with your own before you open the shop.
          </div>
        </div>
      )}
      <PhotoUpload
        purpose="qr"
        label="Your InstaPay QR"
        imageId={imageId}
        emptyText="No QR yet"
        hint="Save the QR from your bank or GCash app, then upload it here as JPG, PNG or WebP, up to 4 MB."
        onChange={(id) => {
          setImageId(id)
          form.changed()
        }}
      />
      {unsaved && (
        <div className="notice">
          <CircleAlert size={20} aria-hidden />
          <div>
            <strong>Check this preview, then press Save.</strong> Scan it with your own phone and make sure your name appears. The shop keeps the old QR until you
            save.
          </div>
        </div>
      )}
      <div className="field">
        <label htmlFor="accountName">Account name</label>
        <input
          id="accountName"
          className="input"
          maxLength={80}
          value={accountName}
          onChange={(event) => setAccountName(event.target.value)}
          aria-invalid={!!form.errors.accountName}
          aria-describedby="accountName-hint accountName-error"
        />
        <FieldError id="accountName-error" message={form.errors.accountName} />
        <p className="hint" id="accountName-hint">
          Use the name customers see when they scan the QR, so they know it is you.
        </p>
      </div>
      <div className="field">
        <label htmlFor="instructions">
          Instructions <span className="optional">(optional)</span>
        </label>
        <textarea
          id="instructions"
          className="input"
          rows={4}
          maxLength={600}
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
          aria-invalid={!!form.errors.instructions}
        />
        <FieldError id="instructions-error" message={form.errors.instructions} />
      </div>
    </SettingsSection>
  )
}
