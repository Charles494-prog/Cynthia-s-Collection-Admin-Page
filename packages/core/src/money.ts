const formatter = new Intl.NumberFormat('en-PH', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export function formatPeso(centavos: number): string {
  const sign = centavos < 0 ? '-' : ''
  return `${sign}₱${formatter.format(Math.abs(centavos) / 100)}`
}

export function parsePeso(input: string): number | null {
  const clean = input.replace(/[₱,\s]/g, '')
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(clean)
  if (!match) return null
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || 0)
}

export function centavosToInput(centavos: number): string {
  return (centavos / 100).toFixed(2)
}

export type PricedLine = { priceCentavos: number; qty: number }

export function lineTotal(line: PricedLine): number {
  const total = line.priceCentavos * line.qty
  if (
    !Number.isSafeInteger(line.priceCentavos) ||
    !Number.isSafeInteger(line.qty) ||
    line.priceCentavos < 0 ||
    line.qty < 0 ||
    !Number.isSafeInteger(total)
  ) {
    throw new RangeError('Invalid amount')
  }
  return total
}

export function subtotal(lines: PricedLine[]): number {
  return lines.reduce((sum, line) => sum + lineTotal(line), 0)
}

export function orderTotal(lines: PricedLine[], deliveryFeeCentavos: number): number {
  return subtotal(lines) + lineTotal({ priceCentavos: deliveryFeeCentavos, qty: 1 })
}
