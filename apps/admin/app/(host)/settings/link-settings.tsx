'use client'

import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { linkBrand, parseWebLink } from '@store/core/links'
import type { SocialLink } from '@store/core/settings'
import { BrandIcon } from '@store/core/ui/brand-icon'
import { FieldError } from '@/components/field'
import { SettingsSection, useSettings } from './settings-section'

type Row = { key: number; label: string; url: string }

export function LinkSettings({ links }: { links: SocialLink[] }) {
  const form = useSettings('links')
  const [rows, setRows] = useState<Row[]>(links.map(({ label, url }, key) => ({ key, label, url })))
  const samples = links.some((link) => link.isSample)

  function update(key: number, change: Partial<Row>) {
    setRows(rows.map((row) => (row.key === key ? { ...row, ...change } : row)))
  }

  return (
    <SettingsSection
      id="links"
      title="Contact links"
      intro="Customers who prefer to message you tap one of these. Add your Facebook page, Messenger, Instagram, TikTok, Viber or any web link."
      form={form}
      onSave={() => void form.save({ links: rows.map(({ label, url }) => ({ label, url })) })}
    >
      {samples && (
        <div className="notice notice-warn">
          <div>
            <strong>Some links are samples.</strong> Replace them with your own, or remove them.
          </div>
        </div>
      )}
      {rows.length === 0 && <p className="hint">No links yet. Without one, customers cannot message you from the shop.</p>}
      <ul className="link-rows">
        {rows.map((row, index) => (
          <li key={row.key}>
            <span className="link-icon">
              <BrandIcon brand={linkBrand(parseWebLink(row.url) ?? '')} size={24} />
            </span>
            <div className="field">
              <label htmlFor={`label-${row.key}`}>Label</label>
              <input
                id={`label-${row.key}`}
                className="input"
                maxLength={40}
                placeholder="Facebook page"
                value={row.label}
                onChange={(event) => update(row.key, { label: event.target.value })}
                aria-invalid={!!form.errors[`links.${index}.label`]}
              />
              <FieldError id={`label-${row.key}-error`} message={form.errors[`links.${index}.label`]} />
            </div>
            <div className="field">
              <label htmlFor={`url-${row.key}`}>Link</label>
              <input
                id={`url-${row.key}`}
                className="input"
                type="url"
                inputMode="url"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={500}
                placeholder="https://facebook.com/yourpage"
                value={row.url}
                onChange={(event) => update(row.key, { url: event.target.value })}
                aria-invalid={!!form.errors[`links.${index}.url`]}
              />
              <FieldError id={`url-${row.key}-error`} message={form.errors[`links.${index}.url`]} />
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Remove ${row.label || 'this link'}`}
              onClick={() => {
                setRows(rows.filter((other) => other.key !== row.key))
                form.changed()
              }}
            >
              <Trash2 size={20} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {rows.length < 8 && (
        <button
          type="button"
          className="btn btn-quiet btn-small add-link"
          onClick={() => setRows([...rows, { key: Math.max(-1, ...rows.map((row) => row.key)) + 1, label: '', url: '' }])}
        >
          <Plus size={18} aria-hidden />
          Add a link
        </button>
      )}
    </SettingsSection>
  )
}
