import { NextResponse, type NextRequest } from 'next/server'
import {
  and,
  desc,
  eq,
  isNull,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import { db } from '@/server/db'
import {
  businesses,
  contacts,
  features,
  scores,
  searchResults,
} from '@/server/db/schema'
import { currentOrg } from '@/server/dal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const org = await currentOrg()
  const sp = req.nextUrl.searchParams
  const searchId = sp.get('searchId') ?? undefined
  const filters = {
    searchId,
    hasEmail: sp.get('hasEmail') === '1',
    noWebsite: sp.get('noWebsite') === '1',
    highScore: sp.get('highScore') === '1',
  }

  const conds: SQL[] = [eq(businesses.orgId, org.id)]
  if (filters.noWebsite)
    conds.push(or(isNull(businesses.website), eq(businesses.website, ''))!)
  if (filters.highScore) conds.push(eq(scores.priority, 'high'))
  if (filters.hasEmail) {
    conds.push(
      sql`EXISTS (SELECT 1 FROM ${contacts} WHERE ${contacts.businessId} = ${businesses.id} AND ${contacts.email} IS NOT NULL)`,
    )
  }

  const q = db
    .select({
      id: businesses.id,
      name: businesses.name,
      category: businesses.category,
      address: businesses.address,
      phone: businesses.phone,
      website: businesses.website,
      score: scores.score,
      priority: scores.priority,
      hasWebsite: features.hasWebsite,
      hasBooking: features.hasBooking,
      hasWhatsapp: features.hasWhatsapp,
    })
    .from(businesses)
    .leftJoin(scores, eq(scores.businessId, businesses.id))
    .leftJoin(features, eq(features.businessId, businesses.id))
    .$dynamic()

  if (searchId) {
    q.innerJoin(
      searchResults,
      and(
        eq(searchResults.businessId, businesses.id),
        eq(searchResults.searchId, searchId),
      ),
    )
  }

  const rows = await q
    .where(and(...conds))
    .orderBy(desc(scores.score), desc(businesses.createdAt))
    .limit(5000)

  // Pull primary email per business in one shot
  const businessIds = rows.map((r) => r.id)
  const emailMap = new Map<string, string>()
  if (businessIds.length > 0) {
    const emailRows = await db
      .select({
        businessId: contacts.businessId,
        email: contacts.email,
      })
      .from(contacts)
      .where(
        and(
          sql`${contacts.businessId} IN (${sql.join(
            businessIds.map((id) => sql`${id}`),
            sql.raw(', '),
          )})`,
          sql`${contacts.email} IS NOT NULL`,
        ),
      )
    for (const e of emailRows) {
      if (e.email && !emailMap.has(e.businessId)) {
        emailMap.set(e.businessId, e.email)
      }
    }
  }

  const headers = [
    'name',
    'category',
    'address',
    'phone',
    'website',
    'email',
    'score',
    'priority',
    'has_website',
    'has_booking',
    'has_whatsapp',
  ]
  const lines: string[] = [headers.join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.name,
        r.category ?? '',
        r.address ?? '',
        r.phone ?? '',
        r.website ?? '',
        emailMap.get(r.id) ?? '',
        String(r.score ?? 0),
        r.priority ?? 'low',
        r.hasWebsite ? '1' : '0',
        r.hasBooking ? '1' : '0',
        r.hasWhatsapp ? '1' : '0',
      ]
        .map(csvCell)
        .join(','),
    )
  }

  const body = lines.join('\n')
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="businesses-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  })
}

function csvCell(v: string | null | undefined): string {
  const s = v ?? ''
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}
