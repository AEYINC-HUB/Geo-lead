import { redirect } from 'next/navigation'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '@/server/db'
import { memberships, orgs } from '@/server/db/schema'
import { verifySession } from '@/server/dal'
import { slugify } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'

async function createOrgAction(formData: FormData) {
  'use server'
  const { userId } = await verifySession()

  const parsed = z
    .object({ name: z.string().min(2).max(60) })
    .safeParse({ name: formData.get('name') })
  if (!parsed.success) redirect('/onboarding?error=invalid')

  const baseSlug = slugify(parsed.data.name) || 'workspace'
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 8)}`

  const [org] = await db
    .insert(orgs)
    .values({ name: parsed.data.name, slug })
    .returning()
  await db.insert(memberships).values({
    userId,
    orgId: org.id,
    role: 'owner',
  })

  redirect('/dashboard')
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const { userId } = await verifySession()
  const existing = await db
    .select({ orgId: memberships.orgId })
    .from(memberships)
    .where(eq(memberships.userId, userId))
    .limit(1)
  if (existing[0]) redirect('/dashboard')
  const sp = await searchParams

  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Create your workspace</CardTitle>
          <CardDescription>
            Workspaces hold your searches, leads, and outreach drafts.
          </CardDescription>
        </CardHeader>
        <form action={createOrgAction}>
          <CardContent className="space-y-4">
            {sp.error ? (
              <p className="text-sm text-destructive">
                Workspace name must be 2&ndash;60 characters.
              </p>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="name">Workspace name</Label>
              <Input
                id="name"
                name="name"
                required
                minLength={2}
                maxLength={60}
                placeholder="Acme Marketing"
              />
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" className="w-full">
              Create workspace
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  )
}
