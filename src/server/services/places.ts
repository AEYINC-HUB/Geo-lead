import 'server-only'
import { env } from '@/env'

export type PlaceV1 = {
  id: string
  displayName?: { text: string; languageCode?: string }
  formattedAddress?: string
  location?: { latitude: number; longitude: number }
  primaryType?: string
  types?: string[]
  nationalPhoneNumber?: string
  internationalPhoneNumber?: string
  websiteUri?: string
}

const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.primaryType',
  'places.types',
  'places.nationalPhoneNumber',
  'places.internationalPhoneNumber',
  'places.websiteUri',
].join(',')

export async function searchTextPlaces({
  keyword,
  location,
  pageSize = 20,
}: {
  keyword: string
  location: string
  pageSize?: number
}): Promise<{ places: PlaceV1[] }> {
  if (!env.GOOGLE_PLACES_API_KEY) {
    throw new Error(
      'GOOGLE_PLACES_API_KEY is not set. Add it to .env.local and restart the dev server.',
    )
  }

  const res = await fetch(
    'https://places.googleapis.com/v1/places:searchText',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY,
        'X-Goog-FieldMask': FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: `${keyword} in ${location}`,
        pageSize,
      }),
      cache: 'no-store',
    },
  )
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Places API ${res.status}: ${body.slice(0, 400)}`)
  }
  const data = (await res.json()) as { places?: PlaceV1[] }
  return { places: data.places ?? [] }
}
