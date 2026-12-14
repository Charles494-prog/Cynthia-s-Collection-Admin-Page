'use client'

import { Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { matchesSearch } from '../search.ts'

export type SearchItem = { id: string; text: string; className?: string; content: ReactNode }

export function ProductSearch({ items, listClass, emptyClass }: { items: SearchItem[]; listClass: string; emptyClass: string }) {
  const [search, setSearch] = useState('')
  const shown = items.filter((item) => matchesSearch(item.text, search))
  return (
    <>
      <div className="product-search" role="search">
        <Search size={19} aria-hidden />
        <input
          type="search"
          className="input"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search products"
          aria-label="Search products"
          autoComplete="off"
          enterKeyHint="search"
          maxLength={80}
        />
      </div>
      <p className="sr-only" role="status">
        {search.trim() ? `${shown.length} ${shown.length === 1 ? 'product' : 'products'} found` : ''}
      </p>
      {shown.length ? (
        <ul className={listClass}>
          {shown.map((item) => (
            <li key={item.id} className={item.className}>
              {item.content}
            </li>
          ))}
        </ul>
      ) : (
        <div className={emptyClass}>
          <h3>No products match “{search.trim()}”</h3>
          <p>Check the spelling or try a shorter word.</p>
          <button type="button" className="btn btn-quiet" onClick={() => setSearch('')}>
            Show all products
          </button>
        </div>
      )}
    </>
  )
}
