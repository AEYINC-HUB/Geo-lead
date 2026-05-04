'use client'
import dynamic from 'next/dynamic'

// Leaflet touches `window` on module load, so it cannot SSR.
// `ssr: false` is only allowed inside a client component, hence this shim.
export const SearchMap = dynamic(
  () => import('./search-map').then((m) => m.SearchMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] items-center justify-center rounded-lg border bg-muted/30 text-sm text-muted-foreground">
        Loading map…
      </div>
    ),
  },
)
