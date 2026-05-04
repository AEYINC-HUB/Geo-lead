import 'server-only'

export type FetchedPage = {
  html: string
  finalUrl: string
  status: number
}

const DEFAULT_TIMEOUT_MS = 12_000
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024 // 2MB
const USER_AGENT = 'GeoLeadBot/1.0 (+https://geolead.ai)'

export async function fetchHtml(
  url: string,
  opts: { timeoutMs?: number; maxBytes?: number } = {},
): Promise<FetchedPage | null> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
    })

    if (!res.ok) return null

    const contentType = res.headers.get('content-type') ?? ''
    if (!/text\/html|application\/xhtml|application\/xml|text\/xml/i.test(contentType)) {
      return null
    }

    const reader = res.body?.getReader()
    if (!reader) return null
    const decoder = new TextDecoder('utf-8', { fatal: false })

    let received = 0
    let html = ''
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      if (value) {
        received += value.byteLength
        if (received > maxBytes) {
          try {
            await reader.cancel()
          } catch {
            /* ignore */
          }
          break
        }
        html += decoder.decode(value, { stream: true })
      }
    }
    html += decoder.decode()

    return { html, finalUrl: res.url, status: res.status }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Build a list of candidate URLs to scrape for a business.
 * Returns the homepage plus likely contact/about pages.
 */
export function candidateUrls(homepage: string): string[] {
  try {
    const u = new URL(homepage)
    const origin = u.origin
    return Array.from(
      new Set([
        u.toString(),
        `${origin}/contact`,
        `${origin}/contact-us`,
        `${origin}/about`,
        `${origin}/about-us`,
      ]),
    )
  } catch {
    return [homepage]
  }
}
