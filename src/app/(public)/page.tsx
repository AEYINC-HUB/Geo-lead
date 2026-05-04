import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MapPin, Sparkles, Mail } from 'lucide-react'

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container flex h-16 items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <MapPin className="h-5 w-5 text-primary" />
            GeoLead AI
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/login" className="text-muted-foreground hover:text-foreground">
              Sign in
            </Link>
            <Link
              href="/login"
              className={cn(buttonVariants({ size: 'sm' }))}
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <section className="container py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Find local businesses that need your help.
          </h1>
          <p className="mt-6 text-lg text-muted-foreground">
            Search by keyword and city. We score every business by lead quality,
            tell you why, and draft outreach you can copy and send.
          </p>
          <div className="mt-10 flex items-center justify-center gap-3">
            <Link
              href="/login"
              className={cn(buttonVariants({ size: 'lg' }))}
            >
              Start free
            </Link>
            <Link
              href="#how"
              className={cn(buttonVariants({ size: 'lg', variant: 'outline' }))}
            >
              How it works
            </Link>
          </div>
        </div>

        <div id="how" className="mx-auto mt-24 grid max-w-4xl gap-8 sm:grid-cols-3">
          <Feature
            icon={<MapPin className="h-5 w-5" />}
            title="Search anywhere"
            body="Type a keyword and a location. We pull verified businesses from Google Places."
          />
          <Feature
            icon={<Sparkles className="h-5 w-5" />}
            title="Score every lead"
            body="Missing website, no booking, no WhatsApp — we surface the gaps you can fix."
          />
          <Feature
            icon={<Mail className="h-5 w-5" />}
            title="Drafts, not spam"
            body="Copy a tailored email or WhatsApp message. You stay in control of every send."
          />
        </div>
      </section>

      <footer className="border-t py-8">
        <div className="container text-center text-sm text-muted-foreground">
          &copy; {new Date().getFullYear()} GeoLead AI
        </div>
      </footer>
    </main>
  )
}

function Feature({
  icon,
  title,
  body,
}: {
  icon: React.ReactNode
  title: string
  body: string
}) {
  return (
    <div className="rounded-lg border p-6">
      <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary">
        {icon}
      </div>
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{body}</p>
    </div>
  )
}
