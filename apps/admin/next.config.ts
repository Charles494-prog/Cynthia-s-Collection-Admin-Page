import type { NextConfig } from 'next'
import { loadEnv, root } from '../../scripts/env.mjs'

loadEnv()

const config: NextConfig = {
  transpilePackages: ['@store/core'],
  serverExternalPackages: ['@libsql/client', 'sharp'],
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  devIndicators: false,
}

export default config
