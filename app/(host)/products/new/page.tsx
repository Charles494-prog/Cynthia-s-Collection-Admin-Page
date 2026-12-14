import type { Metadata } from 'next'
import { requireAdmin } from '@/lib/auth'
import { ProductForm } from '../product-form'

export const metadata: Metadata = { title: 'Add product' }

export default async function NewProductPage() {
  await requireAdmin()
  return <ProductForm product={null} />
}
