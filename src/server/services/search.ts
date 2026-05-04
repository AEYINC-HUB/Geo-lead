import 'server-only'
import { eq } from 'drizzle-orm'
import { db } from '@/server/db'
import {
  businesses,
  features,
  scores,
  searchResults,
  searches,
} from '@/server/db/schema'
import { scrapeGoogleMapsSearch, type Viewport } from './maps-scraper'

export async function runSearch({
  orgId,
  keyword,
  location,
  viewport,
  maxResults = 20,
}: {
  orgId: string
  keyword: string
  location?: string
  viewport?: Viewport | null
  maxResults?: number
}) {
  const [search] = await db
    .insert(searches)
    .values({
      orgId,
      keyword,
      location: location ?? '',
      lat: viewport?.lat ?? null,
      lng: viewport?.lng ?? null,
      zoom: viewport?.zoom ?? null,
      status: 'running',
    })
    .returning()

  try {
    const places = await scrapeGoogleMapsSearch({
      keyword,
      location,
      viewport,
      maxResults,
    })

    let rank = 1
    for (const p of places) {
      const placesRefreshedAt = new Date()

      const upsertValues = {
        orgId,
        placeId: p.placeId,
        name: p.name,
        category: p.category,
        types: p.types,
        address: p.address,
        lat: p.lat,
        lng: p.lng,
        phone: p.phone,
        website: p.website,
        googleMapsUri: p.googleMapsUri,
        plusCode: p.plusCode,
        priceLevel: p.priceLevel,
        rating: p.rating,
        userRatingCount: p.userRatingCount,
        openingHours: p.openingHours,
        temporarilyClosed: p.temporarilyClosed,
        placesRefreshedAt,
      }

      const [biz] = await db
        .insert(businesses)
        .values(upsertValues)
        .onConflictDoUpdate({
          target: [businesses.orgId, businesses.placeId],
          set: upsertValues,
        })
        .returning({ id: businesses.id })

      // Seed features + scores so list joins always work.
      await db
        .insert(features)
        .values({ businessId: biz.id, hasWebsite: !!p.website })
        .onConflictDoNothing()
      await db
        .insert(scores)
        .values({ businessId: biz.id, score: 0, priority: 'low' })
        .onConflictDoNothing()

      await db
        .insert(searchResults)
        .values({ searchId: search.id, businessId: biz.id, rank: rank++ })
        .onConflictDoNothing()
    }

    await db
      .update(searches)
      .set({ status: 'done', resultCount: places.length })
      .where(eq(searches.id, search.id))

    return { searchId: search.id, count: places.length }
  } catch (err) {
    await db
      .update(searches)
      .set({ status: 'failed' })
      .where(eq(searches.id, search.id))
    throw err
  }
}
