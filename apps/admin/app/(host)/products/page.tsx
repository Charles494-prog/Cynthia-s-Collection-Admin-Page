import { Plus } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { getDb } from '@store/core/db'
import { formatPeso } from '@store/core/money'
import { listProducts } from '@store/core/products'
import { ProductSearch } from '@store/core/ui/product-search'
import { LeafMark } from '@/components/leaf-mark'
import { requireAdmin } from '@/lib/auth'
import { HideToggle } from './hide-toggle'

export const metadata: Metadata = { title: 'Products' }

export default async function ProductsPage() {
  await requireAdmin()
  const products = await listProducts(getDb(), { includeHidden: true })
  const samples = products.filter((product) => product.isSample).length
  return (
    <>
      <div className="title-row">
        <h1>Products</h1>
        <Link href="/products/new" className="btn">
          <Plus size={20} aria-hidden />
          Add product
        </Link>
      </div>
      {samples > 0 && (
        <div className="notice notice-warn list-notice">
          <div>
            <strong>{samples === 1 ? '1 product is a sample.' : `${samples} products are samples.`}</strong> Edit them with your real names, photos and prices, or
            delete them, before you open the shop. Saving a sample removes its Sample label.
          </div>
        </div>
      )}
      {products.length ? (
        <ProductSearch
          listClass="product-list"
          emptyClass="blank"
          items={products.map((product) => ({
            id: product.id,
            text: `${product.name} ${product.unit}`,
            className: product.hidden ? 'is-hidden' : undefined,
            content: (
              <>
                <Link href={`/products/${product.id}`} className="product-link">
                  <span className="thumb">{product.imageId ? <img src={`/api/images/${product.imageId}`} alt="" loading="lazy" /> : <LeafMark size={26} />}</span>
                  <span className="product-name">
                    <strong>{product.name}</strong>
                    <span className="hint">
                      {product.unit}
                      {product.isSample && ', sample'}
                    </span>
                  </span>
                  <span className="product-price">{formatPeso(product.priceCentavos)}</span>
                  <span className={product.stock === 0 ? 'product-stock is-out' : product.stock <= 5 ? 'product-stock is-low' : 'product-stock'}>
                    {product.stock === 0 ? 'Sold out' : `${product.stock} in stock`}
                  </span>
                </Link>
                <HideToggle id={product.id} name={product.name} hidden={product.hidden} />
              </>
            ),
          }))}
        />
      ) : (
        <div className="blank">
          <h2>Add your first product</h2>
          <p>Give it a name, a photo, a price and how many you have. It shows up in the shop right away.</p>
          <Link href="/products/new" className="btn">
            Add product
          </Link>
        </div>
      )}
    </>
  )
}
