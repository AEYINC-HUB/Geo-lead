import Link from 'next/link'
import { notFound } from 'next/navigation'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/server/db'
import {
  businesses,
  contacts,
  features,
  insights,
  outreachLogs,
  scores,
} from '@/server/db/schema'
import { currentOrg } from '@/server/dal'
import { buildOutreachDrafts } from '@/server/services/outreach'
import { CopyButton } from '@/components/app/copy-button'
import { EnrichButton } from '@/components/app/enrich-button'
import { Badge } from '@/components/ui/badge'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { cn, formatDate } from '@/lib/utils'
import {
  ArrowLeft,
  Check,
  Clock,
  ExternalLink,
  Hash,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Star,
  X,
} from 'lucide-react'

export default async function BusinessDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const org = await currentOrg()

  const [biz] = await db
    .select()
    .from(businesses)
    .where(eq(businesses.id, id))
    .limit(1)
  if (!biz || biz.orgId !== org.id) notFound()

  const [feat] = await db
    .select()
    .from(features)
    .where(eq(features.businessId, id))
    .limit(1)

  const [score] = await db
    .select()
    .from(scores)
    .where(eq(scores.businessId, id))
    .limit(1)

  const insightRows = await db
    .select()
    .from(insights)
    .where(eq(insights.businessId, id))
    .orderBy(desc(insights.severity))

  const contactRows = await db
    .select()
    .from(contacts)
    .where(eq(contacts.businessId, id))
    .orderBy(desc(contacts.confidence), desc(contacts.createdAt))

  const recentOutreach = await db
    .select()
    .from(outreachLogs)
    .where(eq(outreachLogs.businessId, id))
    .orderBy(desc(outreachLogs.createdAt))
    .limit(5)

  const topInsight = insightRows[0]?.insightText ?? null
  const city = guessCity(biz.address)
  // Use the highest-confidence first name from finder for personalized drafts.
  const recipientFirstName =
    contactRows.find((c) => c.firstName)?.firstName ?? null
  const drafts = buildOutreachDrafts({
    businessName: biz.name,
    category: biz.category,
    city,
    topInsight,
    recipientFirstName,
  })

  return (
    <div className="container py-8">
      <Link
        href="/businesses"
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to businesses
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{biz.name}</h1>
          <p className="text-sm text-muted-foreground">
            {biz.category?.replace(/_/g, ' ') ?? '—'}
            {biz.address ? ` · ${biz.address}` : ''}
          </p>
          <div className="mt-3 flex flex-wrap gap-3 text-sm">
            {biz.website && (
              <a
                href={biz.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                Website
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {biz.phone && (
              <a
                href={`tel:${biz.phone}`}
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <Phone className="h-3 w-3" />
                {biz.phone}
              </a>
            )}
            {biz.googleMapsUri && (
              <a
                href={biz.googleMapsUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                <MapPin className="h-3 w-3" />
                Google Maps
              </a>
            )}
            {biz.rating !== null && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <Star className="h-3 w-3 text-amber-500" />
                {biz.rating.toFixed(1)}
                {biz.userRatingCount
                  ? ` (${biz.userRatingCount.toLocaleString()})`
                  : ''}
              </span>
            )}
            {biz.priceLevel && (
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                {biz.priceLevel}
              </span>
            )}
            {biz.temporarilyClosed && (
              <Badge variant="destructive">Temporarily closed</Badge>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ScorePill score={score?.score ?? 0} priority={score?.priority ?? 'low'} />
          <EnrichButton businessId={biz.id} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Why this lead */}
          <Card>
            <CardHeader>
              <CardTitle>Why this lead?</CardTitle>
              <CardDescription>
                Gaps we detected from public signals.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {biz.enrichmentStatus === 'pending' ? (
                <p className="text-sm text-muted-foreground">
                  Click <em>Enrich now</em> to scrape the site and generate
                  insights.
                </p>
              ) : insightRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No major gaps detected. Probably a tougher lead to pitch.
                </p>
              ) : (
                <ul className="space-y-3">
                  {insightRows.map((i) => (
                    <li
                      key={i.id}
                      className="flex items-start gap-3 rounded-md border p-3"
                    >
                      <SeverityDot severity={i.severity} />
                      <div className="flex-1 text-sm">{i.insightText}</div>
                      <Badge
                        variant={
                          i.severity === 'high'
                            ? 'destructive'
                            : i.severity === 'medium'
                              ? 'warning'
                              : 'secondary'
                        }
                      >
                        {i.severity}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Outreach drafts */}
          <Card>
            <CardHeader>
              <CardTitle>Outreach drafts</CardTitle>
              <CardDescription>
                Tailored using the top insight. Copy &amp; send from your own
                inbox / WhatsApp.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <DraftBlock
                icon={<Mail className="h-4 w-4" />}
                title="Email"
              >
                <div className="mb-2 text-xs text-muted-foreground">
                  Subject
                </div>
                <div className="mb-3 rounded-md border bg-muted/30 px-3 py-2 text-sm">
                  {drafts.email.subject}
                </div>
                <pre className="whitespace-pre-wrap rounded-md border bg-muted/30 px-3 py-2 font-sans text-sm">
                  {drafts.email.body}
                </pre>
                <div className="mt-3">
                  <CopyButton
                    businessId={biz.id}
                    channel="email"
                    subject={drafts.email.subject}
                    text={`Subject: ${drafts.email.subject}\n\n${drafts.email.body}`}
                  />
                </div>
              </DraftBlock>

              <DraftBlock
                icon={<MessageCircle className="h-4 w-4" />}
                title="WhatsApp"
              >
                <pre className="whitespace-pre-wrap rounded-md border bg-muted/30 px-3 py-2 font-sans text-sm">
                  {drafts.whatsapp.body}
                </pre>
                <div className="mt-3">
                  <CopyButton
                    businessId={biz.id}
                    channel="whatsapp"
                    text={drafts.whatsapp.body}
                  />
                </div>
              </DraftBlock>
            </CardContent>
          </Card>

          {recentOutreach.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Recent outreach</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {recentOutreach.map((o) => (
                    <li
                      key={o.id}
                      className="flex items-center justify-between py-2"
                    >
                      <div>
                        <span className="font-medium">{o.channel}</span>{' '}
                        <span className="text-muted-foreground">
                          {o.subject ?? ''}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {o.status} · {formatDate(o.createdAt)}
                      </div>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {/* Contacts */}
          <Card>
            <CardHeader>
              <CardTitle>Contacts</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {biz.phone && (
                <ContactRow
                  icon={<Phone className="h-3.5 w-3.5" />}
                  value={biz.phone}
                  source="places"
                />
              )}
              {contactRows.length === 0 && !biz.phone ? (
                <p className="text-muted-foreground">
                  No contacts yet. Run enrichment.
                </p>
              ) : (
                contactRows.map((c) => (
                  <ContactRow
                    key={c.id}
                    icon={
                      c.email ? (
                        <Mail className="h-3.5 w-3.5" />
                      ) : (
                        <Phone className="h-3.5 w-3.5" />
                      )
                    }
                    value={c.email ?? c.phone ?? ''}
                    source={c.source}
                    person={
                      c.firstName || c.lastName || c.position
                        ? {
                            name:
                              [c.firstName, c.lastName]
                                .filter(Boolean)
                                .join(' ') || null,
                            position: c.position,
                            confidence: c.confidence,
                          }
                        : null
                    }
                  />
                ))
              )}
            </CardContent>
          </Card>

          {/* Features checklist */}
          <Card>
            <CardHeader>
              <CardTitle>Feature checklist</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <FeatureRow ok={!!feat?.hasWebsite} label="Website" />
              <FeatureRow ok={!!feat?.hasBooking} label="Online booking" />
              <FeatureRow ok={!!feat?.hasContactForm} label="Contact form" />
              <FeatureRow ok={!!feat?.hasWhatsapp} label="WhatsApp link" />
              <FeatureRow ok={!!feat?.mobileFriendly} label="Mobile friendly" />
            </CardContent>
          </Card>

          {/* Opening hours */}
          {biz.openingHours?.weekdayDescriptions &&
            biz.openingHours.weekdayDescriptions.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    Hours
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  {biz.openingHours.openNow !== null &&
                    biz.openingHours.openNow !== undefined && (
                      <Badge
                        variant={
                          biz.openingHours.openNow ? 'success' : 'secondary'
                        }
                        className="mb-2"
                      >
                        {biz.openingHours.openNow ? 'Open now' : 'Closed now'}
                      </Badge>
                    )}
                  <ul className="space-y-0.5 text-muted-foreground">
                    {biz.openingHours.weekdayDescriptions.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}

          {/* Plus code */}
          {biz.plusCode && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Hash className="h-4 w-4" />
                  Plus code
                </CardTitle>
              </CardHeader>
              <CardContent>
                <code className="rounded bg-muted px-2 py-1 text-sm">
                  {biz.plusCode}
                </code>
              </CardContent>
            </Card>
          )}

          {/* Score breakdown */}
          {score && Object.keys(score.breakdown ?? {}).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Score breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {Object.entries(score.breakdown ?? {}).map(([k, v]) => (
                    <li key={k} className="flex items-center justify-between">
                      <span className="text-muted-foreground">
                        {k.replace(/_/g, ' ')}
                      </span>
                      <span className="font-mono">+{v}</span>
                    </li>
                  ))}
                  <li className="mt-2 flex items-center justify-between border-t pt-2 font-semibold">
                    <span>Total</span>
                    <span className="font-mono">{score.score}</span>
                  </li>
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function DraftBlock({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-sm font-medium">
        {icon}
        {title}
      </div>
      {children}
    </div>
  )
}

function ScorePill({
  score,
  priority,
}: {
  score: number
  priority: 'low' | 'medium' | 'high'
}) {
  const variant =
    priority === 'high'
      ? 'success'
      : priority === 'medium'
        ? 'warning'
        : 'secondary'
  return (
    <div className="flex items-center gap-2 rounded-md border px-3 py-1.5">
      <span className="font-mono text-lg font-bold">{score}</span>
      <Badge variant={variant}>{priority}</Badge>
    </div>
  )
}

function SeverityDot({ severity }: { severity: 'low' | 'medium' | 'high' }) {
  const cls =
    severity === 'high'
      ? 'bg-destructive'
      : severity === 'medium'
        ? 'bg-amber-500'
        : 'bg-muted-foreground/50'
  return <div className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', cls)} />
}

function FeatureRow({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center justify-between rounded-md px-2 py-1">
      <span>{label}</span>
      {ok ? (
        <Check className="h-4 w-4 text-emerald-600" />
      ) : (
        <X className="h-4 w-4 text-muted-foreground" />
      )}
    </div>
  )
}

function ContactRow({
  icon,
  value,
  source,
  person,
}: {
  icon: React.ReactNode
  value: string
  source: string
  person?: {
    name: string | null
    position: string | null
    confidence: number | null
  } | null
}) {
  if (!value) return null
  return (
    <div className="space-y-1 border-b py-2 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 truncate">
          {icon}
          <span className="truncate">{value}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {person?.confidence !== undefined &&
          person?.confidence !== null ? (
            <Badge
              variant={
                person.confidence >= 80
                  ? 'success'
                  : person.confidence >= 50
                    ? 'warning'
                    : 'secondary'
              }
              className="text-xs"
            >
              {person.confidence}%
            </Badge>
          ) : null}
          <Badge variant="outline" className="text-xs">
            {source}
          </Badge>
        </div>
      </div>
      {person && (person.name || person.position) ? (
        <div className="pl-5 text-xs text-muted-foreground">
          {[person.name, person.position].filter(Boolean).join(' · ')}
        </div>
      ) : null}
    </div>
  )
}

function guessCity(address: string | null): string | null {
  if (!address) return null
  const parts = address.split(',').map((p) => p.trim())
  if (parts.length >= 3) return parts[parts.length - 3] || null
  if (parts.length === 2) return parts[0]
  return null
}
