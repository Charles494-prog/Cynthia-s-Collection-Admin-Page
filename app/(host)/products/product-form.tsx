'use client'

import { ChevronLeft, CircleAlert } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { centavosToInput } from '@store/core/money'
import type { Product } from '@store/core/products'
import { send } from '@store/core/ui/send'
import { fieldErrors, productSchema } from '@store/core/validation'
import { Dialog } from '@/components/dialog'
import { FieldError } from '@/components/field'
import { PhotoUpload } from '@/components/photo-upload'

export function ProductForm({ product }: { product: Product | null }) {
  const router = useRouter()
  const [values, setValues] = useState({
    name: product?.name ?? '',
    summary: product?.summary ?? '',
    description: product?.description ?? '',
    price: product ? centavosToInput(product.priceCentavos) : '',
    unit: product?.unit ?? '',
    stock: product ? String(product.stock) : '',
    hidden: product?.hidden ?? false,
    imageId: product?.imageId ?? null,
  })
  const [stockWas, setStockWas] = useState(product?.stock)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const set = (name: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setValues({ ...values, [name]: event.target.value })

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const body = { ...values, stock: values.stock.trim() === '' ? null : values.stock, stockWas }
    const checked = productSchema.safeParse({ ...body, stock: body.stock ?? 'empty' })
    const found = checked.success ? {} : fieldErrors(checked.error)
    setErrors(found)
    setProblem(null)
    const first = Object.keys(found)[0]
    if (first) {
      form.querySelector<HTMLElement>(`[name="${first}"]`)?.focus()
      return
    }
    setBusy(true)
    const result = await send(product ? `/api/products/${product.id}` : '/api/products', { method: product ? 'PUT' : 'POST', body })
    if (result.ok) {
      router.push('/products')
      router.refresh()
      return
    }
    setBusy(false)
    setErrors(result.fields)
    if (!Object.keys(result.fields).length) setProblem(result.message)
    if (result.code === 'stock_changed') {
      const { stock } = result.data as { stock: number }
      setStockWas(stock)
      setValues({ ...values, stock: String(stock) })
    }
  }

  async function remove() {
    setBusy(true)
    const result = await send(`/api/products/${product?.id}`, { method: 'DELETE' })
    if (result.ok) {
      router.push('/products')
      router.refresh()
      return
    }
    setBusy(false)
    setDeleting(false)
    setProblem(result.message)
  }

  const invalid = (name: string) => ({ 'aria-invalid': !!errors[name], 'aria-describedby': errors[name] ? `${name}-error` : undefined })

  return (
    <>
      <Link href="/products" className="back">
        <ChevronLeft size={20} aria-hidden />
        Products
      </Link>
      <h1 className="solo-title">{product ? 'Edit product' : 'Add product'}</h1>
      <form className="form" onSubmit={save} noValidate>
        <PhotoUpload
          purpose="product"
          label="Photo"
          imageId={values.imageId}
          emptyText="No photo yet"
          hint="JPG, PNG or WebP, up to 4 MB. Tall photos look best."
          onChange={(imageId) => setValues({ ...values, imageId })}
        />
        <div className="field">
          <label htmlFor="name">Product name</label>
          <input id="name" name="name" className="input" maxLength={80} value={values.name} onChange={set('name')} {...invalid('name')} />
          <FieldError id="name-error" message={errors.name} />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="price">Price</label>
            <div className="prefix">
              <span aria-hidden>₱</span>
              <input id="price" name="price" className="input" inputMode="decimal" maxLength={12} placeholder="0.00" value={values.price} onChange={set('price')} {...invalid('price')} />
            </div>
            <FieldError id="price-error" message={errors.price} />
          </div>
          <div className="field">
            <label htmlFor="unit">Size or unit</label>
            <input id="unit" name="unit" className="input" maxLength={40} placeholder="250 g jar" value={values.unit} onChange={set('unit')} {...invalid('unit')} />
            <FieldError id="unit-error" message={errors.unit} />
          </div>
          <div className="field">
            <label htmlFor="stock">In stock</label>
            <input id="stock" name="stock" className="input" inputMode="numeric" maxLength={6} placeholder="0" value={values.stock} onChange={set('stock')} {...invalid('stock')} />
            <FieldError id="stock-error" message={errors.stock} />
          </div>
        </div>
        <div className="field">
          <label htmlFor="summary">
            Short line <span className="optional">(optional)</span>
          </label>
          <input id="summary" name="summary" className="input" maxLength={120} placeholder="One sentence under the name" value={values.summary} onChange={set('summary')} {...invalid('summary')} />
          <FieldError id="summary-error" message={errors.summary} />
        </div>
        <div className="field">
          <label htmlFor="description">
            Description <span className="optional">(optional)</span>
          </label>
          <textarea id="description" name="description" className="input" rows={6} maxLength={2000} value={values.description} onChange={set('description')} {...invalid('description')} />
          <FieldError id="description-error" message={errors.description} />
          <p className="hint">Say what it is and how to enjoy it. Do not say that it treats or cures an illness.</p>
        </div>
        <label className="check">
          <input type="checkbox" checked={values.hidden} onChange={(event) => setValues({ ...values, hidden: event.target.checked })} />
          <span>
            <strong>Hide from the shop</strong>
            <span className="hint">You can show it again at any time.</span>
          </span>
        </label>
        {problem && (
          <div className="notice notice-danger" role="alert">
            <CircleAlert size={20} aria-hidden />
            <div>{problem}</div>
          </div>
        )}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>
            {busy && <span className="spinner" aria-hidden />}
            {product ? 'Save changes' : 'Add product'}
          </button>
          {product && (
            <button type="button" className="btn btn-text is-danger" onClick={() => setDeleting(true)}>
              Delete product
            </button>
          )}
        </div>
      </form>
      {deleting && product && (
        <Dialog title={`Delete ${product.name}?`} onClose={() => setDeleting(false)}>
          <p>It disappears from the shop for good, with its photo. Past orders keep its name and price. If you may sell it again, hide it instead.</p>
          <div className="dialog-actions">
            <button type="button" className="btn btn-quiet" onClick={() => setDeleting(false)}>
              Keep it
            </button>
            <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>
              Delete for good
            </button>
          </div>
        </Dialog>
      )}
    </>
  )
}
