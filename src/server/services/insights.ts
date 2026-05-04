import 'server-only'

export type InsightInputs = {
  hasWebsite: boolean
  hasBooking: boolean
  hasContactForm: boolean
  hasWhatsapp: boolean
  mobileFriendly: boolean
}

export type Insight = {
  code: string
  insightText: string
  severity: 'low' | 'medium' | 'high'
}

/**
 * Generate human-readable insights from a feature checklist.
 * One insight per detected gap, severity-tagged so we can sort by impact.
 */
export function generateInsights(inputs: InsightInputs): Insight[] {
  const out: Insight[] = []

  if (!inputs.hasWebsite) {
    out.push({
      code: 'no_website',
      severity: 'high',
      insightText:
        'No website found. Customers searching online can’t verify hours, services, or trust signals — a one-page site usually closes that gap in days.',
    })
  }

  if (!inputs.hasBooking) {
    out.push({
      code: 'no_booking',
      severity: 'high',
      insightText:
        'No online booking detected (Calendly, Cal.com, Acuity, Booksy, Fresha). Many local customers won’t call — they expect to book in two taps from their phone.',
    })
  }

  if (!inputs.mobileFriendly) {
    out.push({
      code: 'no_mobile',
      severity: 'medium',
      insightText:
        'Site has no responsive viewport set, so it likely renders as a tiny desktop page on phones. That alone hurts Google rankings and bounces mobile traffic.',
    })
  }

  if (!inputs.hasContactForm) {
    out.push({
      code: 'no_contact_form',
      severity: 'medium',
      insightText:
        'No contact form on the homepage or contact page. Visitors who don’t want to call have nowhere to leave their details.',
    })
  }

  if (!inputs.hasWhatsapp) {
    out.push({
      code: 'no_whatsapp',
      severity: 'low',
      insightText:
        'No WhatsApp link. For service businesses in many markets, a click-to-chat link converts far better than email.',
    })
  }

  return out
}
