'use client'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'
import type { Map as LeafletMap } from 'leaflet'
import {
  MapContainer,
  TileLayer,
  useMapEvents,
  useMap,
} from 'react-leaflet'
import { Loader2, Locate, MapPin, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

// Default to z14 (~5 km wide) instead of z13 (~10 km) so a fresh search
// targets a neighbourhood, not half the city.
const NAIROBI = { lat: -1.2921, lng: 36.8219, zoom: 14 }

export type Viewport = { lat: number; lng: number; zoom: number }

export function SearchMap({
  initial,
}: {
  initial?: Viewport | null
}) {
  const [vp, setVp] = useState<Viewport>(initial ?? NAIROBI)
  const [target, setTarget] = useState<Viewport | null>(null)
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState<string | null>(null)
  const [addressQuery, setAddressQuery] = useState('')
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState<string | null>(null)
  const mapRef = useRef<LeafletMap | null>(null)

  async function findAddress() {
    const q = addressQuery.trim()
    if (!q) return
    setGeocodeError(null)
    setGeocoding(true)
    try {
      const url = new URL('https://nominatim.openstreetmap.org/search')
      url.searchParams.set('q', q)
      url.searchParams.set('format', 'json')
      url.searchParams.set('limit', '1')
      // Bias to current viewport so "Karen" matches Karen-Nairobi, not Karen-Texas.
      const bounds = mapRef.current?.getBounds()
      if (bounds) {
        const sw = bounds.getSouthWest()
        const ne = bounds.getNorthEast()
        url.searchParams.set(
          'viewbox',
          `${sw.lng},${sw.lat},${ne.lng},${ne.lat}`,
        )
      }
      const res = await fetch(url.toString(), {
        headers: { 'Accept-Language': 'en' },
      })
      if (!res.ok) {
        setGeocodeError(`Geocoding failed (${res.status})`)
        return
      }
      const data = (await res.json()) as Array<{
        lat: string
        lon: string
        display_name?: string
      }>
      if (data.length === 0) {
        setGeocodeError(`No results for "${q}"`)
        return
      }
      const first = data[0]
      setTarget({
        lat: parseFloat(first.lat),
        lng: parseFloat(first.lon),
        zoom: 15,
      })
      setAddressQuery('')
    } catch {
      setGeocodeError('Could not reach geocoder.')
    } finally {
      setGeocoding(false)
    }
  }

  // Snap the map to a new center when "Use my location" fires.
  useEffect(() => {
    if (target) {
      // clear after one frame so the controller picks it up
      const t = setTimeout(() => setTarget(null), 0)
      return () => clearTimeout(t)
    }
  }, [target])

  // React 18 strict mode double-mounts in dev; without this cleanup, the
  // second mount tries to attach a fresh Leaflet map to the same DOM node
  // and throws "Map container is already initialized."
  useEffect(() => {
    return () => {
      mapRef.current?.remove()
      mapRef.current = null
    }
  }, [])

  return (
    <div className="relative h-[420px] overflow-hidden rounded-lg border">
      <MapContainer
        ref={mapRef}
        center={[vp.lat, vp.lng]}
        zoom={vp.zoom}
        scrollWheelZoom
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <ViewportTracker onChange={setVp} />
        {target ? <FlyTo target={target} /> : null}
      </MapContainer>

      {/* Fixed center pin — search radius is whatever fits in the viewport */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <MapPin className="h-8 w-8 fill-primary stroke-background drop-shadow" />
      </div>

      {/* Find-by-address — NOT a <form> (would submit the outer search form
          when Enter is pressed). Manual onKeyDown handler instead. */}
      <div className="absolute left-2 top-2 flex flex-col gap-1">
        <div className="flex items-stretch gap-1 rounded-md bg-background/95 p-1 shadow">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={addressQuery}
              onChange={(e) => setAddressQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  e.stopPropagation()
                  findAddress()
                }
              }}
              placeholder="Find a place…"
              className="h-8 w-52 pl-7 text-xs"
            />
          </div>
          <Button
            type="button"
            size="sm"
            onClick={findAddress}
            disabled={geocoding || !addressQuery.trim()}
            className="h-8"
          >
            {geocoding ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              'Go'
            )}
          </Button>
        </div>
        {geocodeError ? (
          <div className="max-w-[260px] rounded bg-destructive px-2 py-1 text-xs text-destructive-foreground shadow">
            {geocodeError}
          </div>
        ) : null}
      </div>

      {/* Coord readout */}
      <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-background/90 px-2 py-1 font-mono text-xs text-muted-foreground">
        {vp.lat.toFixed(4)}, {vp.lng.toFixed(4)} &middot; z{vp.zoom}{' '}
        <span
          className={
            vp.zoom < 13
              ? 'text-amber-600'
              : vp.zoom > 16
                ? 'text-amber-600'
                : ''
          }
        >
          ({zoomHint(vp.zoom)})
        </span>
      </div>

      {/* Locate me */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={locating}
          onClick={() => {
            setLocateError(null)
            if (!('geolocation' in navigator)) {
              setLocateError('Browser does not support geolocation.')
              return
            }
            // Geolocation requires a secure context (HTTPS or localhost).
            // If you opened the app via the LAN IP it'll silently fail.
            if (
              typeof window !== 'undefined' &&
              !window.isSecureContext
            ) {
              setLocateError(
                'Geolocation needs HTTPS or localhost. Open http://localhost:3000 instead of the LAN IP.',
              )
              return
            }
            setLocating(true)
            navigator.geolocation.getCurrentPosition(
              (pos) => {
                setLocating(false)
                setTarget({
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude,
                  zoom: 15,
                })
              },
              (err) => {
                setLocating(false)
                setLocateError(
                  err.code === err.PERMISSION_DENIED
                    ? 'Location permission denied.'
                    : err.code === err.POSITION_UNAVAILABLE
                      ? 'Location unavailable. Pan the map manually.'
                      : err.code === err.TIMEOUT
                        ? 'Location lookup timed out.'
                        : 'Could not get location.',
                )
              },
              { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
            )
          }}
        >
          <Locate
            className={`h-3.5 w-3.5 ${locating ? 'animate-pulse' : ''}`}
          />
          {locating ? 'Locating…' : 'Use my location'}
        </Button>
        {locateError ? (
          <div className="max-w-[260px] rounded bg-destructive px-2 py-1 text-xs text-destructive-foreground shadow">
            {locateError}
          </div>
        ) : null}
      </div>

      {/* Hidden form fields — server action picks these up */}
      <input type="hidden" name="lat" value={vp.lat} />
      <input type="hidden" name="lng" value={vp.lng} />
      <input type="hidden" name="zoom" value={vp.zoom} />
    </div>
  )
}

function ViewportTracker({
  onChange,
}: {
  onChange: (vp: Viewport) => void
}) {
  const map = useMapEvents({
    moveend: () => {
      const c = map.getCenter()
      onChange({ lat: c.lat, lng: c.lng, zoom: map.getZoom() })
    },
    zoomend: () => {
      const c = map.getCenter()
      onChange({ lat: c.lat, lng: c.lng, zoom: map.getZoom() })
    },
  })
  return null
}

function zoomHint(z: number): string {
  if (z >= 16) return 'block'
  if (z >= 14) return 'neighbourhood'
  if (z >= 12) return 'city'
  if (z >= 10) return 'metro'
  return 'region'
}

function FlyTo({ target }: { target: Viewport }) {
  const map = useMap()
  useEffect(() => {
    map.flyTo([target.lat, target.lng], target.zoom, { duration: 0.8 })
  }, [target, map])
  return null
}
