import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
  // react-leaflet v4 leaves Leaflet's internal map state attached to the
  // DOM during React 18 strict mode's dev-only double-mount, which crashes
  // with "Map container is already initialized." v5 fixes it but requires
  // React 19 (incompatible with Next 15). Strict mode is dev-only — prod
  // builds never double-mount — so disabling here is purely a dev-mode
  // workaround until we can move to React 19.
  reactStrictMode: false,
  serverExternalPackages: ['pg', 'pg-boss', 'cheerio'],
  eslint: { ignoreDuringBuilds: true },
  // Silence the "multiple lockfiles" workspace-root warning by pinning to
  // this project's directory (a stray lockfile at C:\laragon\www\ confused
  // Next's auto-detection).
  outputFileTracingRoot: __dirname,
}

export default nextConfig
