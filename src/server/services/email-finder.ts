import 'server-only'
import { env } from '@/env'

export type FoundEmail = {
  email: string
  confidence: number | null
  firstName: string | null
  lastName: string | null
  position: string | null
}

export type EmailFinder = {
  findEmailsByDomain(domain: string): Promise<FoundEmail[]>
}

export function getEmailFinder(): EmailFinder | null {
  if (!env.HUNTER_API_KEY) return null
  return new HunterFinder(env.HUNTER_API_KEY)
}

/**
 * Pull the registrable domain from a full website URL.
 * `https://www.acme.co.uk/contact` → `acme.co.uk`
 */
export function extractDomain(website: string | null): string | null {
  if (!website) return null
  try {
    const url = new URL(
      website.startsWith('http') ? website : `https://${website}`,
    )
    return url.hostname.replace(/^www\./i, '').toLowerCase() || null
  } catch {
    return null
  }
}

class HunterFinder implements EmailFinder {
  constructor(private apiKey: string) {}

  async findEmailsByDomain(domain: string): Promise<FoundEmail[]> {
    const url = new URL('https://api.hunter.io/v2/domain-search')
    url.searchParams.set('domain', domain)
    url.searchParams.set('limit', '10')
    url.searchParams.set('api_key', this.apiKey)

    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 10_000)
    try {
      const res = await fetch(url.toString(), { signal: ctrl.signal })
      if (!res.ok) {
        // 401 bad key, 404 no domain, 429 rate-limited — all non-fatal.
        // Logging the status helps tuning quota usage.
        console.warn(
          `[email-finder] hunter ${res.status} for domain=${domain}`,
        )
        return []
      }
      const data = (await res.json()) as {
        data?: {
          emails?: Array<{
            value?: string
            confidence?: number
            first_name?: string | null
            last_name?: string | null
            position?: string | null
          }>
        }
      }
      const out: FoundEmail[] = []
      for (const e of data.data?.emails ?? []) {
        if (!e.value) continue
        out.push({
          email: e.value.toLowerCase(),
          confidence:
            typeof e.confidence === 'number' ? e.confidence : null,
          firstName: e.first_name ?? null,
          lastName: e.last_name ?? null,
          position: e.position ?? null,
        })
      }
      return out
    } catch (err) {
      console.warn(
        `[email-finder] hunter error for domain=${domain}:`,
        err instanceof Error ? err.message : err,
      )
      return []
    } finally {
      clearTimeout(timer)
    }
  }
}
