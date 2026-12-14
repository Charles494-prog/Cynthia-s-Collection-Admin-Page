export const searchable = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

export function matchesSearch(text: string, search: string): boolean {
  const target = searchable(text)
  return searchable(search)
    .split(/\s+/)
    .every((word) => target.includes(word))
}
