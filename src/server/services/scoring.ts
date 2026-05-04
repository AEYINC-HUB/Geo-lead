import 'server-only'

export type ScoreInputs = {
  hasWebsite: boolean
  hasBooking: boolean
  hasEmail: boolean
  hasContactForm: boolean
  hasWhatsapp: boolean
  mobileFriendly: boolean
}

export type ScoreResult = {
  score: number
  priority: 'low' | 'medium' | 'high'
  breakdown: Record<string, number>
}

/**
 * Lead score: higher = more "gap" = more reason to pitch.
 *
 * Rules (from spec):
 *   no_website     +30
 *   no_booking     +25
 *   email          +20  (we can reach them)
 *   no_mobile      +15  (no viewport meta tag)
 *   no_contact_form +10
 *   no_whatsapp     +8
 *
 * Priority: >=60 high, >=30 medium, else low.
 */
export function computeScore(inputs: ScoreInputs): ScoreResult {
  const breakdown: Record<string, number> = {}

  if (!inputs.hasWebsite) breakdown.no_website = 30
  if (!inputs.hasBooking) breakdown.no_booking = 25
  if (inputs.hasEmail) breakdown.email = 20
  if (!inputs.mobileFriendly) breakdown.no_mobile = 15
  if (!inputs.hasContactForm) breakdown.no_contact_form = 10
  if (!inputs.hasWhatsapp) breakdown.no_whatsapp = 8

  const score = Object.values(breakdown).reduce((a, b) => a + b, 0)
  const priority: ScoreResult['priority'] =
    score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low'

  return { score, priority, breakdown }
}
