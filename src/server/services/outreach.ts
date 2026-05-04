import 'server-only'

export type OutreachContext = {
  businessName: string
  category?: string | null
  city?: string | null
  topInsight?: string | null
  senderName?: string
  // When we have a contact's first name (e.g. from Hunter.io), greet them
  // by name instead of the generic team-level salutation.
  recipientFirstName?: string | null
}

export type OutreachDrafts = {
  email: { subject: string; body: string }
  whatsapp: { body: string }
}

function firstSentence(s: string): string {
  const m = s.match(/[^.!?\n]+[.!?]?/)
  return (m?.[0] ?? s).trim()
}

export function buildOutreachDrafts(ctx: OutreachContext): OutreachDrafts {
  const name = ctx.businessName.trim()
  const cat = ctx.category?.replace(/_/g, ' ') ?? null
  const city = ctx.city ?? null
  const sender = ctx.senderName ?? 'there'
  const insightLead = ctx.topInsight
    ? firstSentence(ctx.topInsight)
    : `I came across ${name} and thought I’d reach out.`

  const where = city ? ` here in ${city}` : ''
  const what = cat ? ` ${cat}` : ''

  const subject = `Quick idea for ${name}`
  const greeting = ctx.recipientFirstName
    ? `Hi ${ctx.recipientFirstName.trim()},`
    : `Hi ${name} team,`

  const emailBody = [
    greeting,
    '',
    insightLead,
    '',
    `I help${what ? ` ${what}` : ''} businesses${where} fix small things like this so the next customer who searches for you actually books. Happy to send over a quick teardown if useful — no obligation.`,
    '',
    `Best,`,
    sender,
  ].join('\n')

  const whatsappBody = [
    `Hi${ctx.recipientFirstName ? ` ${ctx.recipientFirstName.trim()}` : ''}! Quick note about ${name}: ${insightLead}`,
    '',
    `Want me to send a short walkthrough of how to fix it? Free, no pitch.`,
  ].join('\n')

  return {
    email: { subject, body: emailBody },
    whatsapp: { body: whatsappBody },
  }
}
