import 'server-only'
import { and, eq } from 'drizzle-orm'
import { db } from '@/server/db'
import {
  businesses,
  contacts,
  features,
  insights,
  scores,
} from '@/server/db/schema'
import { candidateUrls, fetchHtml } from './scraper'
import { extractSignals, mergeSignals, type ExtractedSignals } from './extractor'
import { computeScore } from './scoring'
import { generateInsights } from './insights'
import { extractDomain, getEmailFinder } from './email-finder'

export async function enrichBusiness(businessId: string) {
  const [biz] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1)
  if (!biz) throw new Error(`business ${businessId} not found`)

  await db
    .update(businesses)
    .set({ enrichmentStatus: 'running' })
    .where(eq(businesses.id, businessId))

  let merged: ExtractedSignals | null = null

  if (biz.website) {
    const urls = candidateUrls(biz.website)
    const parts: ExtractedSignals[] = []
    for (const url of urls) {
      const page = await fetchHtml(url)
      if (page) {
        parts.push(extractSignals(page.html, page.finalUrl))
      }
    }
    if (parts.length > 0) merged = mergeSignals(parts)
  }

  // ---- Persist features ----
  const hasWebsite = !!biz.website
  const hasBooking = !!merged?.bookingProvider
  const hasWhatsapp = !!merged?.whatsapp
  const hasContactForm = !!merged?.hasContactForm
  const mobileFriendly = !!merged?.mobileFriendly
  const socials = merged?.socials ?? {}

  await db
    .insert(features)
    .values({
      businessId,
      hasWebsite,
      hasBooking,
      hasWhatsapp,
      hasContactForm,
      mobileFriendly,
      socials,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: features.businessId,
      set: {
        hasWebsite,
        hasBooking,
        hasWhatsapp,
        hasContactForm,
        mobileFriendly,
        socials,
        updatedAt: new Date(),
      },
    })

  // ---- Persist contacts (scraped emails/phones) ----
  if (merged) {
    for (const email of merged.emails) {
      await db
        .insert(contacts)
        .values({
          businessId,
          email,
          phone: null,
          source: 'scraped',
        })
        .onConflictDoNothing()
    }
    for (const phone of merged.phones) {
      // Phones from scrape land without email; we don't have a uq on phone,
      // so just check before insert to avoid pure duplicates.
      const existing = await db
        .select({ id: contacts.id })
        .from(contacts)
        .where(
          and(eq(contacts.businessId, businessId), eq(contacts.phone, phone)),
        )
        .limit(1)
      if (!existing[0]) {
        await db.insert(contacts).values({
          businessId,
          email: null,
          phone,
          source: 'scraped',
        })
      }
    }
  }

  // ---- Domain → email finder (Hunter.io if HUNTER_API_KEY is set) ----
  let finderEmailCount = 0
  const finder = getEmailFinder()
  const domain = extractDomain(biz.website)
  if (finder && domain) {
    const found = await finder.findEmailsByDomain(domain)
    for (const f of found) {
      await db
        .insert(contacts)
        .values({
          businessId,
          email: f.email,
          phone: null,
          source: 'finder',
          confidence: f.confidence,
          firstName: f.firstName,
          lastName: f.lastName,
          position: f.position,
        })
        .onConflictDoNothing()
    }
    finderEmailCount = found.length
  }

  // ---- Score ----
  const hasEmail =
    (merged?.emails.length ?? 0) > 0 || finderEmailCount > 0
  const score = computeScore({
    hasWebsite,
    hasBooking,
    hasEmail,
    hasContactForm,
    hasWhatsapp,
    mobileFriendly,
  })
  await db
    .insert(scores)
    .values({
      businessId,
      score: score.score,
      priority: score.priority,
      breakdown: score.breakdown,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: scores.businessId,
      set: {
        score: score.score,
        priority: score.priority,
        breakdown: score.breakdown,
        updatedAt: new Date(),
      },
    })

  // ---- Insights: replace the set ----
  const generated = generateInsights({
    hasWebsite,
    hasBooking,
    hasContactForm,
    hasWhatsapp,
    mobileFriendly,
  })
  await db.delete(insights).where(eq(insights.businessId, businessId))
  if (generated.length > 0) {
    await db
      .insert(insights)
      .values(
        generated.map((g) => ({
          businessId,
          code: g.code,
          insightText: g.insightText,
          severity: g.severity,
        })),
      )
  }

  // ---- Mark business done ----
  await db
    .update(businesses)
    .set({
      enrichmentStatus: 'done',
      enrichedAt: new Date(),
    })
    .where(eq(businesses.id, businessId))

  return { score: score.score, priority: score.priority }
}
