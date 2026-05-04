import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { auth } from '@/server/auth'
import { db } from '@/server/db'
import { memberships, orgs, users } from '@/server/db/schema'

/**
 * Confirms a session exists; redirects to /login otherwise.
 * Cached per request via React.cache.
 */
export const verifySession = cache(async () => {
  const session = await auth()
  if (!session?.user?.id) {
    redirect('/login')
  }
  return {
    userId: session.user.id,
    email: session.user.email ?? null,
    name: session.user.name ?? null,
    image: session.user.image ?? null,
  }
})

export const currentUser = cache(async () => {
  const { userId } = await verifySession()
  const [u] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  if (!u) redirect('/login')
  return u
})

/**
 * Returns the user's first (and currently only) org membership.
 * Redirects to /onboarding if the user has no org yet.
 */
export const currentOrg = cache(async () => {
  const { userId } = await verifySession()
  const rows = await db
    .select({
      orgId: memberships.orgId,
      role: memberships.role,
      orgName: orgs.name,
      orgSlug: orgs.slug,
    })
    .from(memberships)
    .innerJoin(orgs, eq(memberships.orgId, orgs.id))
    .where(eq(memberships.userId, userId))
    .limit(1)

  const m = rows[0]
  if (!m) redirect('/onboarding')
  return { id: m.orgId, name: m.orgName, slug: m.orgSlug, role: m.role }
})
