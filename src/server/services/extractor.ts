import 'server-only'
import * as cheerio from 'cheerio'

export type ExtractedSignals = {
  emails: string[]
  phones: string[]
  socials: Record<string, string>
  whatsapp: string | null
  bookingProvider: string | null // calendly | cal.com | acuity | booksy | fresha | null
  hasContactForm: boolean
  mobileFriendly: boolean
}

const EMAIL_RE =
  /\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,24}\b/g

// Loose international-ish phone matcher; we de-dupe + normalize after.
const PHONE_RE =
  /(?:\+?\d{1,3}[\s\-.])?(?:\(?\d{2,4}\)?[\s\-.]?)?\d{3,4}[\s\-.]?\d{3,4}/g

const SOCIAL_HOSTS: Record<string, string> = {
  'facebook.com': 'facebook',
  'fb.com': 'facebook',
  'instagram.com': 'instagram',
  'twitter.com': 'twitter',
  'x.com': 'twitter',
  'linkedin.com': 'linkedin',
  'tiktok.com': 'tiktok',
  'youtube.com': 'youtube',
  'youtu.be': 'youtube',
  'pinterest.com': 'pinterest',
}

const BOOKING_HOSTS: Array<{ host: RegExp; key: string }> = [
  { host: /(^|\.)calendly\.com$/i, key: 'calendly' },
  { host: /(^|\.)cal\.com$/i, key: 'cal.com' },
  { host: /(^|\.)acuityscheduling\.com$/i, key: 'acuity' },
  { host: /(^|\.)booksy\.com$/i, key: 'booksy' },
  { host: /(^|\.)fresha\.com$/i, key: 'fresha' },
]

function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, '')
  if (digits.length < 7 || digits.length > 16) return null
  return digits
}

export function extractSignals(html: string, baseUrl?: string): ExtractedSignals {
  const $ = cheerio.load(html)
  const text = $.root().text()

  // Emails: from text + mailto links
  const emailSet = new Set<string>()
  for (const m of text.match(EMAIL_RE) ?? []) emailSet.add(m.toLowerCase())
  $('a[href^="mailto:"]').each((_, el) => {
    const href = $(el).attr('href') ?? ''
    const addr = href.replace(/^mailto:/i, '').split('?')[0].trim()
    if (addr && EMAIL_RE.test(addr)) emailSet.add(addr.toLowerCase())
    EMAIL_RE.lastIndex = 0
  })

  // Phones: from tel: links + visible text
  const phoneSet = new Set<string>()
  $('a[href^="tel:"]').each((_, el) => {
    const href = $(el).attr('href') ?? ''
    const v = normalizePhone(href.replace(/^tel:/i, ''))
    if (v) phoneSet.add(v)
  })
  for (const m of text.match(PHONE_RE) ?? []) {
    const v = normalizePhone(m)
    if (v) phoneSet.add(v)
  }

  // Socials, WhatsApp, booking
  const socials: Record<string, string> = {}
  let whatsapp: string | null = null
  let bookingProvider: string | null = null

  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') ?? ''
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) {
      return
    }
    let url: URL | null = null
    try {
      url = baseUrl ? new URL(href, baseUrl) : new URL(href)
    } catch {
      return
    }
    const host = url.hostname.toLowerCase()

    // WhatsApp
    if (
      host === 'wa.me' ||
      host === 'api.whatsapp.com' ||
      host.endsWith('.whatsapp.com')
    ) {
      whatsapp = url.toString()
    }

    // Booking
    if (!bookingProvider) {
      for (const b of BOOKING_HOSTS) {
        if (b.host.test(host)) {
          bookingProvider = b.key
          break
        }
      }
    }

    // Socials
    for (const [domain, key] of Object.entries(SOCIAL_HOSTS)) {
      if (host === domain || host.endsWith(`.${domain}`)) {
        if (!socials[key]) socials[key] = url.toString()
        break
      }
    }
  })

  // Contact form: a <form> containing an email-shaped input
  let hasContactForm = false
  $('form').each((_, form) => {
    const $form = $(form)
    if (
      $form.find('input[type="email"], input[name*="email" i]').length > 0
    ) {
      hasContactForm = true
      return false // break
    }
    return undefined
  })

  // Mobile-friendly heuristic: viewport meta tag present
  const mobileFriendly =
    $('meta[name="viewport"]').length > 0 ||
    $('meta[name="VIEWPORT"]').length > 0

  return {
    emails: Array.from(emailSet).slice(0, 10),
    phones: Array.from(phoneSet).slice(0, 10),
    socials,
    whatsapp,
    bookingProvider,
    hasContactForm,
    mobileFriendly,
  }
}

export function mergeSignals(
  parts: ExtractedSignals[],
): ExtractedSignals {
  const out: ExtractedSignals = {
    emails: [],
    phones: [],
    socials: {},
    whatsapp: null,
    bookingProvider: null,
    hasContactForm: false,
    mobileFriendly: false,
  }
  const emailSet = new Set<string>()
  const phoneSet = new Set<string>()
  for (const p of parts) {
    p.emails.forEach((e) => emailSet.add(e))
    p.phones.forEach((p2) => phoneSet.add(p2))
    Object.assign(out.socials, p.socials)
    if (!out.whatsapp && p.whatsapp) out.whatsapp = p.whatsapp
    if (!out.bookingProvider && p.bookingProvider)
      out.bookingProvider = p.bookingProvider
    if (p.hasContactForm) out.hasContactForm = true
    if (p.mobileFriendly) out.mobileFriendly = true
  }
  out.emails = Array.from(emailSet).slice(0, 10)
  out.phones = Array.from(phoneSet).slice(0, 10)
  return out
}
