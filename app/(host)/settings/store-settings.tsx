'use client'

import { useState } from 'react'
import type { Settings } from '@store/core/settings'
import { FieldError } from '@/components/field'
import { SettingsSection, useSettings } from './settings-section'

const FIELDS = [
  { name: 'storeName', label: 'Store name', max: 60, rows: 1 },
  { name: 'heroTitle', label: 'Front page headline', max: 80, rows: 1 },
  { name: 'heroText', label: 'Text under the headline', max: 240, rows: 3 },
  { name: 'storyTitle', label: 'Story title', max: 80, rows: 1 },
  { name: 'storyText', label: 'Your story', max: 1200, rows: 6 },
] as const

export function StoreSettings({ settings }: { settings: Settings }) {
  const form = useSettings('store')
  const [values, setValues] = useState({
    storeName: settings.storeName,
    heroTitle: settings.heroTitle,
    heroText: settings.heroText,
    storyTitle: settings.storyTitle,
    storyText: settings.storyText,
  })
  return (
    <SettingsSection id="store" title="Store and front page" intro="The name and words customers see first." form={form} onSave={() => void form.save(values)}>
      {FIELDS.map((field) => {
        const shared = {
          id: field.name,
          className: 'input',
          maxLength: field.max,
          value: values[field.name],
          'aria-invalid': !!form.errors[field.name],
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValues({ ...values, [field.name]: event.target.value }),
        }
        return (
          <div className="field" key={field.name}>
            <label htmlFor={field.name}>{field.label}</label>
            {field.rows === 1 ? <input {...shared} /> : <textarea {...shared} rows={field.rows} />}
            <FieldError id={`${field.name}-error`} message={form.errors[field.name]} />
          </div>
        )
      })}
    </SettingsSection>
  )
}
