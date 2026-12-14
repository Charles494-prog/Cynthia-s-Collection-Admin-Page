import next from 'eslint-config-next/core-web-vitals'
import typescript from 'eslint-config-next/typescript'

const config = [
  { ignores: ['**/.next/**', '**/node_modules/**', 'data/**', '.verify/**', '**/next-env.d.ts'] },
  ...next,
  ...typescript,
  {
    settings: { next: { rootDir: ['apps/*/'] } },
    rules: { '@next/next/no-img-element': 'off', '@next/next/no-location-assign-relative-destination': 'off', '@next/next/no-html-link-for-pages': 'off' },
  },
]

export default config
