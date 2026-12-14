import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getDb } from '@store/core/db'
import { getProduct } from '@store/core/products'
import { requireAdmin } from '@/lib/auth'
import { ProductForm } from '../product-form'

export const metadata: Metadata = { title: 'Edit product' }

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const product = await getProduct(getDb(), (await params).id)
  if (!product) notFound()
  return <ProductForm product={product} />
}
