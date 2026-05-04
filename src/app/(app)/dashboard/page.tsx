import Link from 'next/link'
import { and, count, desc, eq } from 'drizzle-orm'
import { db } from '@/server/db'
import { businesses, searches, scores } from '@/server/db/schema'
import { currentOrg } from '@/server/dal'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'
import { cn, formatDate } from '@/lib/utils'
import { Search } from 'lucide-react'

export default async function DashboardPage() {
  const org = await currentOrg()

  const [{ value: bizCount }] = await db
    .select({ value: count() })
    .from(businesses)
    .where(eq(businesses.orgId, org.id))

  const [{ value: searchCount }] = await db
    .select({ value: count() })
    .from(searches)
    .where(eq(searches.orgId, org.id))

  const [{ value: highCount }] = await db
    .select({ value: count() })
    .from(scores)
    .innerJoin(businesses, eq(scores.businessId, businesses.id))
    .where(
      and(eq(businesses.orgId, org.id), eq(scores.priority, 'high')),
    )

  const recent = await db
    .select()
    .from(searches)
    .where(eq(searches.orgId, org.id))
    .orderBy(desc(searches.createdAt))
    .limit(5)

  return (
    <div className="container py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Workspace: {org.name}
          </p>
        </div>
        <Link
          href="/searches/new"
          className={cn(buttonVariants({}))}
        >
          <Search className="h-4 w-4" />
          New search
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Searches" value={searchCount} />
        <StatCard label="Businesses" value={bizCount} />
        <StatCard label="High-priority leads" value={highCount} />
      </div>

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Recent searches</CardTitle>
          <CardDescription>Your last five searches.</CardDescription>
        </CardHeader>
        <CardContent>
          {recent.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No searches yet.{' '}
              <Link
                href="/searches/new"
                className="text-primary hover:underline"
              >
                Run your first search
              </Link>
              .
            </p>
          ) : (
            <ul className="divide-y">
              {recent.map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between py-3"
                >
                  <div>
                    <div className="font-medium">{s.keyword}</div>
                    <div className="text-sm text-muted-foreground">
                      {s.location} &middot; {s.resultCount} results &middot;{' '}
                      {formatDate(s.createdAt)}
                    </div>
                  </div>
                  <Link
                    href={`/businesses?searchId=${s.id}`}
                    className={cn(
                      buttonVariants({ variant: 'outline', size: 'sm' }),
                    )}
                  >
                    View results
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-3xl">{value}</CardTitle>
      </CardHeader>
    </Card>
  )
}
