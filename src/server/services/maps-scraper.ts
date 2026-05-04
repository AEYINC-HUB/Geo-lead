import 'server-only'
import { chromium, type Browser, type Page } from 'playwright'
import type { OpeningHours } from '@/server/db/schema'

export type ScrapedPlace = {
  placeId: string
  name: string
  category: string | null
  types: string[]
  address: string | null
  lat: number | null
  lng: number | null
  phone: string | null
  website: string | null
  googleMapsUri: string | null
  plusCode: string | null
  priceLevel: string | null
  rating: number | null
  userRatingCount: number | null
  openingHours: OpeningHours | null
  temporarilyClosed: boolean
}

const HEADLESS = process.env.SCRAPER_HEADLESS !== '0'
const SLOW_MO_MS = process.env.SCRAPER_DEBUG === '1' ? 200 : 0
const PAGE_TIMEOUT_MS = 60_000
const PANEL_WAIT_MS = 15_000

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

function log(...args: unknown[]) {
  console.log('[maps-scraper]', ...args)
}

export type Viewport = {
  lat: number
  lng: number
  zoom: number // Google/Leaflet zoom level, typically 3..20
}

/**
 * Scrape a Google Maps text search.
 *
 * Two query modes:
 *   - Viewport mode (preferred): pass `viewport` and just the keyword. We
 *     build `/maps/search/<keyword>/@<lat>,<lng>,<zoom>z`, which makes Google
 *     search inside the visible map area — same trick as panning the real
 *     Maps UI, lets a generic word like "dental" return many local results.
 *   - Text mode (fallback): pass `location` as a free-text string and we
 *     concat `<keyword> <location>` like before.
 *
 * Returns one row per place. Slow (~2s per result + ~10s overhead).
 */
export async function scrapeGoogleMapsSearch({
  keyword,
  location,
  viewport,
  maxResults = 20,
  language = 'en',
}: {
  keyword: string
  location?: string
  viewport?: Viewport | null
  maxResults?: number
  language?: string
}): Promise<ScrapedPlace[]> {
  let url: string
  if (viewport) {
    url =
      `https://www.google.com/maps/search/${encodeURIComponent(keyword.trim())}` +
      `/@${viewport.lat.toFixed(7)},${viewport.lng.toFixed(7)},${viewport.zoom}z` +
      `?hl=${language}`
  } else {
    const query = `${keyword} ${location ?? ''}`.trim()
    url = `https://www.google.com/maps/search/${encodeURIComponent(query)}?hl=${language}`
  }

  log('start', { url, headless: HEADLESS, maxResults, viewport: viewport ?? null })

  const browser: Browser = await chromium.launch({
    headless: HEADLESS,
    slowMo: SLOW_MO_MS,
    args: ['--lang=' + language, '--disable-blink-features=AutomationControlled'],
  })
  try {
    const ctx = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      locale: language,
      userAgent: USER_AGENT,
    })
    const page = await ctx.newPage()
    await page.goto(url, {
      timeout: PAGE_TIMEOUT_MS,
      waitUntil: 'domcontentloaded',
    })

    await dismissConsent(page)
    log('after consent, url =', page.url())

    const mode = await Promise.race<'feed' | 'place' | 'none'>([
      page
        .waitForSelector('[role="feed"]', { timeout: PANEL_WAIT_MS })
        .then(() => 'feed' as const)
        .catch(() => 'none' as const),
      page
        .waitForSelector('h1.DUwDvf, h1.fontHeadlineLarge', {
          timeout: PANEL_WAIT_MS,
        })
        .then(() => 'place' as const)
        .catch(() => 'none' as const),
    ])
    log('detected mode =', mode)

    if (mode === 'place') {
      const single = await extractDetail(page)
      log('place mode result:', single?.name ?? '(extraction failed)')
      return single ? [single] : []
    }
    if (mode === 'none') {
      log('no feed and no place panel detected — likely consent or block page')
      return []
    }

    await scrollFeed(page, maxResults)

    // Each result card has an `a.hfpxzc` whose href embeds the unique
    // placeId (`/maps/place/.../data=!...!1s<id>!...`). Capturing it
    // up-front gives us a deterministic per-card wait condition.
    const linkData = await page.$$eval('a.hfpxzc', (els) =>
      els.map((el) => {
        const href = (el as HTMLAnchorElement).getAttribute('href') ?? ''
        const m = href.match(/!1s([^!?&]+)/)
        return { href, placeId: m ? decodeURIComponent(m[1]) : null }
      }),
    )
    const fallbackCount = await page.$$eval(
      '[role="feed"] [role="article"]',
      (els) => els.length,
    )
    const withId = linkData.filter((d) => d.placeId).length
    log(
      'cards loaded — links:',
      linkData.length,
      'articles:',
      fallbackCount,
      'with placeId:',
      withId,
    )

    const target = Math.min(linkData.length, maxResults)
    const results: ScrapedPlace[] = []
    const seenPlaceIds = new Set<string>()

    for (let i = 0; i < target; i++) {
      const expected = linkData[i].placeId
      if (!expected) {
        log(`card #${i + 1}: no placeId in href, skipping`)
        continue
      }
      if (seenPlaceIds.has(expected)) {
        log(`card #${i + 1}: dup placeId in feed, skipping`)
        continue
      }

      try {
        const links = await page.$$('a.hfpxzc')
        const link = links[i]
        if (!link) {
          log(`card #${i + 1}: link missing on re-query, stopping`)
          break
        }
        await link.scrollIntoViewIfNeeded().catch(() => {})
        await link.click({ delay: 30 })

        // URL must include the expected placeId AND the place-panel h1
        // must be populated. Without the h1 check we can race ahead and
        // extract while Google still shows the "Results" header in the DOM.
        await page.waitForFunction(
          (id: string) => {
            if (!window.location.href.includes(id)) return false
            const h = document.querySelector('h1.DUwDvf')
            const text = (h?.textContent ?? '').trim()
            // Must exist, not be empty, and not be the search header
            return (
              text.length > 0 &&
              !/^results?$/i.test(text) &&
              !/^\d+\s+result/i.test(text)
            )
          },
          expected,
          { timeout: PANEL_WAIT_MS },
        )
        // Settle for buttons (phone/website/hours) to populate.
        await page.waitForTimeout(500)

        const place = await extractDetail(page)
        if (!place) {
          log(`card #${i + 1}: extraction returned null`)
          continue
        }
        // Authoritative placeId comes from the card's href, captured before
        // we clicked. Reading it from window.location.href post-click can
        // race with Maps' SPA URL update and yield a stale (shared) value,
        // which collapses every business into one row via the upsert.
        place.placeId = expected
        seenPlaceIds.add(place.placeId)
        results.push(place)
        log(`card #${i + 1}: ${place.name}${place.rating ? ` ★${place.rating}` : ''}`)
      } catch (err) {
        log(
          `card #${i + 1}: error -`,
          err instanceof Error ? err.message : err,
        )
        continue
      }
    }

    log('done, results:', results.length)
    return results
  } finally {
    await browser.close().catch(() => {})
  }
}

async function dismissConsent(page: Page) {
  // Cookie consent comes in two flavors:
  //  1. Pre-page redirect to consent.google.com — full-screen choice
  //  2. In-page banner on maps.google.com itself
  await page.waitForTimeout(800) // give any banner time to render

  if (page.url().includes('consent.google.com')) {
    log('on consent.google.com, dismissing…')
    for (const re of [/reject all/i, /accept all/i, /i agree/i]) {
      const btn = page.getByRole('button', { name: re }).first()
      if (await btn.isVisible({ timeout: 2500 }).catch(() => false)) {
        await btn.click().catch(() => {})
        await page
          .waitForLoadState('domcontentloaded', { timeout: 15_000 })
          .catch(() => {})
        await page.waitForTimeout(1000)
        return
      }
    }
  }

  for (const label of ['Reject all', 'Accept all', 'I agree', 'Got it', 'Dismiss']) {
    const btn = page.getByRole('button', { name: label }).first()
    if (await btn.isVisible({ timeout: 1000 }).catch(() => false)) {
      log('dismissing in-page consent:', label)
      await btn.click().catch(() => {})
      await page.waitForTimeout(600)
      return
    }
  }
}

async function scrollFeed(page: Page, maxResults: number) {
  const FEED_SEL = '[role="feed"]'
  let prevCount = 0
  let stableTicks = 0

  for (let i = 0; i < 25; i++) {
    const count = await page.$$eval(
      `${FEED_SEL} [role="article"]`,
      (els) => els.length,
    )
    if (count >= maxResults) return

    // Detect "You've reached the end of the list"
    const reachedEnd = await page.evaluate((sel) => {
      const feed = document.querySelector(sel)
      if (!feed) return false
      return /reached the end of the list/i.test(feed.textContent ?? '')
    }, FEED_SEL)
    if (reachedEnd) return

    if (count === prevCount) {
      stableTicks++
      if (stableTicks >= 3) return
    } else {
      stableTicks = 0
    }
    prevCount = count

    await page.evaluate((sel) => {
      const feed = document.querySelector(sel) as HTMLElement | null
      if (feed) feed.scrollTop = feed.scrollHeight
    }, FEED_SEL)
    await page.waitForTimeout(1200)
  }
}

/**
 * Extract a place from the currently-shown right-side detail panel.
 * Runs entirely in the browser context.
 */
async function extractDetail(page: Page): Promise<ScrapedPlace | null> {
  return page.evaluate(() => {
    const t = (sel: string) =>
      document.querySelector(sel)?.textContent?.trim() || null

    // ONLY the place-panel h1. Fallbacks like h1.fontHeadlineLarge match
    // the search-results "Results" header and produce phantom rows.
    const name = t('h1.DUwDvf')
    if (
      !name ||
      /^results?$/i.test(name) ||
      /^\d+\s+result/i.test(name)
    ) {
      return null
    }

    const mapsUri = window.location.href

    // placeId from /maps/place/.../data=!4m...!1s<id>! pattern
    let placeId: string | null = null
    const idMatch = mapsUri.match(/!1s([^!?&]+)/)
    if (idMatch) placeId = decodeURIComponent(idMatch[1])
    if (!placeId) {
      const cidMatch = mapsUri.match(/[?&]cid=(\d+)/)
      if (cidMatch) placeId = `cid:${cidMatch[1]}`
    }
    // Last resort: stable hash of name + url
    if (!placeId) placeId = `url:${mapsUri}`

    // Coords from @lat,lng,zoom
    let lat: number | null = null
    let lng: number | null = null
    const c = mapsUri.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)
    if (c) {
      lat = parseFloat(c[1])
      lng = parseFloat(c[2])
    }

    // Rating + review count.
    //
    // KEY: the left-result-feed cards each have their own `div.F7nice` and
    // `[role="img"][aria-label*="star"]` — a global query returns the
    // FIRST card's rating regardless of which place we just opened.
    // Scope to the panel that contains the unique `h1.DUwDvf`.
    let rating: number | null = null
    let userRatingCount: number | null = null

    function findRatingContainer(h1: Element | null): Element | null {
      if (!h1) return null
      let cur: Element | null = h1
      for (let i = 0; i < 8 && cur; i++) {
        const f = cur.querySelector('div.F7nice')
        if (f) return f
        cur = cur.parentElement
      }
      return null
    }

    const h1Title = document.querySelector('h1.DUwDvf')
    const ratingContainer = findRatingContainer(h1Title)
    if (ratingContainer) {
      const starEl = ratingContainer.querySelector(
        '[role="img"][aria-label*="star" i]',
      )
      const ariaText = starEl?.getAttribute('aria-label') ?? ''

      // Prefer a decimal in the aria-label ("4.6 stars" or "Rated 4.6 ...")
      const dec = ariaText.match(/(\d+[.,]\d+)/)
      if (dec) {
        const n = parseFloat(dec[1].replace(',', '.'))
        if (n >= 0 && n <= 5) rating = n
      }
      // Fallback: F7nice text content like "4.8(7)"
      if (rating === null) {
        const tm = (ratingContainer.textContent ?? '').match(/(\d+[.,]\d+)/)
        if (tm) {
          const n = parseFloat(tm[1].replace(',', '.'))
          if (n >= 0 && n <= 5) rating = n
        }
      }

      // Review count: parens in F7nice text, fallback to aria
      const rcText = (ratingContainer.textContent ?? '').match(
        /\((\d[\d,.]*)\)/,
      )
      if (rcText) {
        userRatingCount = parseInt(rcText[1].replace(/[,.]/g, ''), 10)
      } else {
        const reviewEl = ratingContainer.querySelector(
          'button[aria-label*="review" i], a[aria-label*="review" i]',
        )
        const reviewAria = reviewEl?.getAttribute('aria-label') ?? ''
        const m = reviewAria.match(/(\d[\d,.]*)/)
        if (m) userRatingCount = parseInt(m[1].replace(/[,.]/g, ''), 10)
      }
    }
    if (userRatingCount === null) {
      // Fallback: a button like "1,234 reviews"
      const reviewsBtn = Array.from(
        document.querySelectorAll('button[aria-label*="review" i]'),
      ).find((b) =>
        /\d/.test(b.getAttribute('aria-label') ?? ''),
      ) as HTMLElement | undefined
      const aria = reviewsBtn?.getAttribute('aria-label') ?? ''
      const m = aria.match(/(\d[\d,.]*)/)
      if (m) userRatingCount = parseInt(m[1].replace(/[,.]/g, ''), 10)
    }

    // Category
    let category: string | null = null
    const catEl = document.querySelector(
      'button[jsaction*="category"], button[jsaction*="pane.rating.category"]',
    )
    category = catEl?.textContent?.trim() || null
    const types: string[] = []
    if (category) types.push(category.toLowerCase().replace(/\s+/g, '_'))

    // Phone
    let phone: string | null = null
    const phoneEl = document.querySelector('button[data-item-id^="phone:tel:"]')
    if (phoneEl) {
      const id = phoneEl.getAttribute('data-item-id') ?? ''
      const tel = id.replace(/^phone:tel:/, '')
      phone =
        tel ||
        phoneEl.querySelector('div.fontBodyMedium')?.textContent?.trim() ||
        null
    }

    // Website
    let website: string | null = null
    const webEl = document.querySelector('a[data-item-id="authority"]')
    if (webEl) website = (webEl as HTMLAnchorElement).href || null

    // Address
    let address: string | null = null
    const addrEl = document.querySelector('button[data-item-id="address"]')
    if (addrEl) {
      const aria = addrEl.getAttribute('aria-label') ?? ''
      address =
        aria.replace(/^Address:\s*/i, '').trim() ||
        addrEl.textContent?.trim() ||
        null
    }

    // Plus code
    let plusCode: string | null = null
    const plusEl = document.querySelector('button[data-item-id^="oloc"]')
    if (plusEl) {
      const aria = plusEl.getAttribute('aria-label') ?? ''
      plusCode =
        aria.replace(/^Plus code:\s*/i, '').trim() ||
        plusEl.textContent?.trim() ||
        null
    }

    // Price level: a span containing only $ symbols
    let priceLevel: string | null = null
    const priceEl = document.querySelector(
      'span[aria-label^="Price: "], span[aria-label^="Price"]',
    )
    if (priceEl) {
      const aria = priceEl.getAttribute('aria-label') ?? ''
      const inner = priceEl.textContent?.trim() || ''
      // prefer the visible $ token; fall back to "Price: Inexpensive"
      if (/^\$+$/.test(inner) && inner.length <= 4) priceLevel = inner
      else if (aria) priceLevel = aria.replace(/^Price:\s*/i, '').trim() || null
    }

    // Hours from button[data-item-id="oh"] aria-label
    let openingHours: {
      weekdayDescriptions: string[]
      openNow: boolean | null
    } | null = null
    const hoursEl =
      document.querySelector('button[data-item-id="oh"]') ||
      document.querySelector('[aria-label^="Hours" i][role="button"]')
    if (hoursEl) {
      const aria = hoursEl.getAttribute('aria-label') ?? ''
      const cleaned = aria.replace(/^Hours\s*[;,:]?\s*/i, '')
      const parts = cleaned
        .split(/[;]/)
        .map((s) => s.trim())
        .filter(Boolean)
      const dayLines = parts.filter((p) =>
        /(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/i.test(p),
      )
      let openNow: boolean | null = null
      if (/^\s*Open/i.test(cleaned)) openNow = true
      else if (/^\s*Closed/i.test(cleaned)) openNow = false
      openingHours = { weekdayDescriptions: dayLines, openNow }
    }

    const bodyText = document.body.innerText
    const temporarilyClosed = /Temporarily closed/i.test(bodyText)

    return {
      placeId,
      name,
      category,
      types,
      address,
      lat,
      lng,
      phone,
      website,
      googleMapsUri: mapsUri,
      plusCode,
      priceLevel,
      rating,
      userRatingCount,
      openingHours,
      temporarilyClosed,
    }
  })
}
