import { redirect } from 'next/navigation'
import { z } from 'zod'
import { currentOrg } from '@/server/dal'
import { runSearch } from '@/server/services/search'
import { SubmitButton } from '@/components/app/submit-button'
import { SearchMap } from '@/components/app/search-map-client'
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

async function searchAction(formData: FormData) {
  'use server'
  const org = await currentOrg()
  const parsed = z
    .object({
      keyword: z.string().min(2).max(80),
      // Optional free-text label; viewport is the source of truth for "where"
      location: z.string().max(120).optional().default(''),
      lat: z.coerce.number().min(-90).max(90),
      lng: z.coerce.number().min(-180).max(180),
      zoom: z.coerce.number().min(2).max(21),
    })
    .safeParse({
      keyword: formData.get('keyword'),
      location: formData.get('location') ?? '',
      lat: formData.get('lat'),
      lng: formData.get('lng'),
      zoom: formData.get('zoom'),
    })
  if (!parsed.success) redirect('/searches/new?error=invalid')

  const { searchId } = await runSearch({
    orgId: org.id,
    keyword: parsed.data.keyword,
    location: parsed.data.location,
    viewport: {
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      zoom: parsed.data.zoom,
    },
  })
  redirect(`/businesses?searchId=${searchId}`)
}

export default async function NewSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  await currentOrg()
  const sp = await searchParams

  return (
    <div className="container max-w-3xl py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">New search</h1>
        <p className="text-sm text-muted-foreground">
          Pan and zoom the map to the area you want to search, then type what
          you&apos;re looking for. Generic words like &ldquo;dental&rdquo; or
          &ldquo;plumber&rdquo; work best.{' '}
          <span className="text-foreground">
            Tip: results come from the entire visible map, not just the pin.
          </span>{' '}
          Zoom in for a tighter neighbourhood, out for a city sweep.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Search area &amp; keyword</CardTitle>
          <CardDescription>
            We scrape Google Maps inside the visible map area. Up to 20
            businesses, ~30&ndash;90 seconds. Keep this tab open.
          </CardDescription>
        </CardHeader>
        <form action={searchAction}>
          <CardContent className="space-y-4">
            {sp.error ? (
              <p className="text-sm text-destructive">
                Check your inputs and try again.
              </p>
            ) : null}

            <div className="space-y-2">
              <Label>Search area</Label>
              <SearchMap />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="keyword">Keyword</Label>
                <Input
                  id="keyword"
                  name="keyword"
                  required
                  minLength={2}
                  maxLength={80}
                  placeholder="dental"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="location">
                  Label{' '}
                  <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="location"
                  name="location"
                  maxLength={120}
                  placeholder="Karen, Nairobi"
                />
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <SubmitButton
              className="w-full"
              pendingLabel="Searching Google Maps…"
            >
              Search this area
            </SubmitButton>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}
