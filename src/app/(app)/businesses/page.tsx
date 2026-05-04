import Link from 'next/link'
import {
  and,
  count,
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
  features,
  scores,
  searchResults,
  contacts,
} from '@/server/db/schema'
import { currentOrg } from '@/server/dal'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

// Always re-query so a freshly-completed search shows up immediately
// instead of serving Next's cached server-component output.
export const dynamic = 'force-dynamic'

const PAGE_SIZE = 25

type SP = {
  searchId?: string
  hasEmail?: string
  noWebsite?: string
  highScore?: string
  page?: string
}

export default async function BusinessesPage({
  searchParams,
}: {
  searchParams: Promise<SP>
}) {
  const org = await currentOrg()
  const sp = await searchParams

  const page = Math.max(1, Number(sp.page ?? 1))
  const filters = {
    searchId: sp.searchId,
    hasEmail: sp.hasEmail === '1',
    noWebsite: sp.noWebsite === '1',
    highScore: sp.highScore === '1',
  }

  const where = buildWhere(org.id, filters)

  const baseQuery = db
    .select({
      id: businesses.id,
      name: businesses.name,
      category: businesses.category,
      address: businesses.address,
      website: businesses.website,
      phone: businesses.phone,
      rating: businesses.rating,
      userRatingCount: businesses.userRatingCount,
      enrichmentStatus: businesses.enrichmentStatus,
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

  if (filters.searchId) {
    baseQuery.innerJoin(
      searchResults,
      and(
        eq(searchResults.businessId, businesses.id),
        eq(searchResults.searchId, filters.searchId),
      ),
    )
  }

  const rows = await baseQuery
    .where(where)
    .orderBy(desc(scores.score), desc(businesses.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)

  // Count for pagination
  const countQuery = db
    .select({ value: count() })
    .from(businesses)
    .leftJoin(scores, eq(scores.businessId, businesses.id))
    .$dynamic()
  if (filters.searchId) {
    countQuery.innerJoin(
      searchResults,
      and(
        eq(searchResults.businessId, businesses.id),
        eq(searchResults.searchId, filters.searchId),
      ),
    )
  }
  const [{ value: total }] = await countQuery.where(where)

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const exportHref = buildHref('/api/businesses/export', filters)

  return (
    <div className="container py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Businesses</h1>
          <p className="text-sm text-muted-foreground">
            {total} {total === 1 ? 'lead' : 'leads'}
            {filters.searchId ? ' from this search' : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href={exportHref}
            className={cn(buttonVariants({ variant: 'outline' }))}
            prefetch={false}
          >
            Export CSV
          </Link>
          <Link
            href="/searches/new"
            className={cn(buttonVariants({}))}
          >
            New search
          </Link>
        </div>
      </div>

      <FilterBar filters={filters} searchId={sp.searchId} />

      <div className="mt-4 overflow-hidden rounded-lg border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <Th>Business</Th>
              <Th>Category</Th>
              <Th>Rating</Th>
              <Th>Score</Th>
              <Th>Signals</Th>
              <Th>Status</Th>
              <th className="w-1" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                  No businesses match these filters.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted/30">
                  <Td>
                    <div className="font-medium">{r.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {r.address ?? '—'}
                    </div>
                  </Td>
                  <Td className="text-muted-foreground">
                    {r.category?.replace(/_/g, ' ') ?? '—'}
                  </Td>
                  <Td>
                    <RatingCell
                      rating={r.rating}
                      reviews={r.userRatingCount}
                    />
                  </Td>
                  <Td>
                    <ScoreBadge
                      score={r.score ?? 0}
                      priority={r.priority ?? 'low'}
                    />
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {r.hasWebsite ? null : (
                        <Badge variant="warning">No website</Badge>
                      )}
                      {r.hasBooking ? null : (
                        <Badge variant="outline">No booking</Badge>
                      )}
                      {r.hasWhatsapp ? null : (
                        <Badge variant="outline">No WhatsApp</Badge>
                      )}
                    </div>
                  </Td>
                  <Td className="text-xs text-muted-foreground">
                    {r.enrichmentStatus}
                  </Td>
                  <Td>
                    <Link
                      href={`/businesses/${r.id}`}
                      className={cn(
                        buttonVariants({ variant: 'ghost', size: 'sm' }),
                      )}
                    >
                      Open
                    </Link>
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Pagination
        page={page}
        totalPages={totalPages}
        filters={filters}
        searchId={sp.searchId}
      />
    </div>
  )
}

function buildWhere(
  orgId: string,
  f: { searchId?: string; hasEmail: boolean; noWebsite: boolean; highScore: boolean },
): SQL<unknown> {
  const conds: SQL[] = [eq(businesses.orgId, orgId)]
  if (f.noWebsite) {
    conds.push(or(isNull(businesses.website), eq(businesses.website, ''))!)
  }
  if (f.highScore) {
    conds.push(eq(scores.priority, 'high'))
  }
  if (f.hasEmail) {
    conds.push(
      sql`EXISTS (SELECT 1 FROM ${contacts} WHERE ${contacts.businessId} = ${businesses.id} AND ${contacts.email} IS NOT NULL)`,
    )
  }
  return and(...conds)!
}

function RatingCell({
  rating,
  reviews,
}: {
  rating: number | null
  reviews: number | null
}) {
  if (rating === null && (reviews === null || reviews === 0)) {
    return <span className="text-muted-foreground">—</span>
  }
  return (
    <div className="flex items-baseline gap-1.5">
      {rating !== null && (
        <span className="font-mono font-medium">{rating.toFixed(1)}</span>
      )}
      {reviews ? (
        <span className="text-xs text-muted-foreground">
          ({reviews.toLocaleString()})
        </span>
      ) : null}
    </div>
  )
}

function ScoreBadge({
  score,
  priority,
}: {
  score: number
  priority: 'low' | 'medium' | 'high'
}) {
  const variant =
    priority === 'high' ? 'success' : priority === 'medium' ? 'warning' : 'secondary'
  return (
    <div className="flex items-center gap-2">
      <span className="font-mono font-semibold">{score}</span>
      <Badge variant={variant}>{priority}</Badge>
    </div>
  )
}

function FilterBar({
  filters,
  searchId,
}: {
  filters: { hasEmail: boolean; noWebsite: boolean; highScore: boolean }
  searchId?: string
}) {
  const make = (override: Partial<typeof filters>) =>
    buildHref('/businesses', { ...filters, ...override, searchId })

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterChip active={filters.hasEmail} href={make({ hasEmail: !filters.hasEmail })}>
        Has email
      </FilterChip>
      <FilterChip active={filters.noWebsite} href={make({ noWebsite: !filters.noWebsite })}>
        No website
      </FilterChip>
      <FilterChip active={filters.highScore} href={make({ highScore: !filters.highScore })}>
        High score
      </FilterChip>
      {(filters.hasEmail || filters.noWebsite || filters.highScore) && (
        <Link
          href={buildHref('/businesses', { searchId })}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Clear
        </Link>
      )}
    </div>
  )
}

function FilterChip({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      className={cn(
        'inline-flex h-8 items-center rounded-full border px-3 text-xs transition-colors',
        active
          ? 'border-primary bg-primary text-primary-foreground'
          : 'hover:bg-accent',
      )}
    >
      {children}
    </Link>
  )
}

function Pagination({
  page,
  totalPages,
  filters,
  searchId,
}: {
  page: number
  totalPages: number
  filters: { hasEmail: boolean; noWebsite: boolean; highScore: boolean }
  searchId?: string
}) {
  if (totalPages <= 1) return null
  const prevHref = buildHref('/businesses', {
    ...filters,
    searchId,
    page: page - 1,
  })
  const nextHref = buildHref('/businesses', {
    ...filters,
    searchId,
    page: page + 1,
  })
  return (
    <div className="mt-4 flex items-center justify-between text-sm">
      <span className="text-muted-foreground">
        Page {page} of {totalPages}
      </span>
      <div className="flex gap-2">
        <Link
          href={prevHref}
          aria-disabled={page <= 1}
          className={cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            page <= 1 && 'pointer-events-none opacity-50',
          )}
        >
          Previous
        </Link>
        <Link
          href={nextHref}
          aria-disabled={page >= totalPages}
          className={cn(
            buttonVariants({ variant: 'outline', size: 'sm' }),
            page >= totalPages && 'pointer-events-none opacity-50',
          )}
        >
          Next
        </Link>
      </div>
    </div>
  )
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="px-4 py-3 font-medium">{children}</th>
}
function Td({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return <td className={cn('px-4 py-3 align-top', className)}>{children}</td>
}

function buildHref(
  pathname: string,
  params: Record<string, string | number | boolean | undefined>,
): string {
  const u = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === false) continue
    if (typeof v === 'boolean') {
      u.set(k, '1')
    } else {
      u.set(k, String(v))
    }
  }
  const q = u.toString()
  return q ? `${pathname}?${q}` : pathname
}
