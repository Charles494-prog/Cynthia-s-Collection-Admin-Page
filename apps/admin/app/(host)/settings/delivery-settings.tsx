'use client'

import { useState } from 'react'
import { centavosToInput } from '@store/core/money'
import type { Settings } from '@store/core/settings'
import { FieldError } from '@/components/field'
import { SettingsSection, useSettings } from './settings-section'

export function DeliverySettings({ settings }: { settings: Settings }) {
  const form = useSettings('delivery')
  const [values, setValues] = useState({
    deliveryEnabled: settings.deliveryEnabled,
    deliveryFee: centavosToInput(settings.deliveryFeeCentavos),
    deliveryNote: settings.deliveryNote,
    pickupEnabled: settings.pickupEnabled,
    pickupAddress: settings.pickupAddress,
  })

  return (
    <SettingsSection
      id="delivery"
      title="Delivery and pickup"
      intro="Choose how customers can get their orders. The fee is added to every delivery order."
      form={form}
      onSave={() => void form.save(values)}
    >
      <label className="check">
        <input type="checkbox" checked={values.deliveryEnabled} onChange={(event) => setValues({ ...values, deliveryEnabled: event.target.checked })} />
        <span>
          <strong>Offer delivery</strong>
        </span>
      </label>
      <FieldError id="delivery-error" message={form.errors.deliveryEnabled} />
      {values.deliveryEnabled && (
        <div className="field-row is-two">
          <div className="field">
            <label htmlFor="deliveryFee">Delivery fee</label>
            <div className="prefix">
              <span aria-hidden>₱</span>
              <input
                id="deliveryFee"
                className="input"
                inputMode="decimal"
                maxLength={12}
                value={values.deliveryFee}
                onChange={(event) => setValues({ ...values, deliveryFee: event.target.value })}
                aria-invalid={!!form.errors.deliveryFee}
              />
            </div>
            <FieldError id="deliveryFee-error" message={form.errors.deliveryFee} />
          </div>
          <div className="field">
            <label htmlFor="deliveryNote">
              Delivery note <span className="optional">(optional)</span>
            </label>
            <input
              id="deliveryNote"
              className="input"
              maxLength={200}
              value={values.deliveryNote}
              onChange={(event) => setValues({ ...values, deliveryNote: event.target.value })}
            />
            <FieldError id="deliveryNote-error" message={form.errors.deliveryNote} />
          </div>
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={values.pickupEnabled} onChange={(event) => setValues({ ...values, pickupEnabled: event.target.checked })} />
        <span>
          <strong>Offer pickup</strong>
        </span>
      </label>
      {values.pickupEnabled && (
        <div className="field">
          <label htmlFor="pickupAddress">Pickup address and hours</label>
          <textarea
            id="pickupAddress"
            className="input"
            rows={3}
            maxLength={300}
            value={values.pickupAddress}
            onChange={(event) => setValues({ ...values, pickupAddress: event.target.value })}
            aria-invalid={!!form.errors.pickupAddress}
          />
          <FieldError id="pickupAddress-error" message={form.errors.pickupAddress} />
        </div>
      )}
    </SettingsSection>
  )
}
