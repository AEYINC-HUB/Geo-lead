import Link from 'next/link'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Mail, MapPin } from 'lucide-react'

export default function CheckEmailPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-8 flex items-center justify-center gap-2 font-semibold"
        >
          <MapPin className="h-5 w-5 text-primary" />
          GeoLead AI
        </Link>
        <Card>
          <CardHeader className="items-center text-center">
            <div className="mb-2 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Mail className="h-6 w-6" />
            </div>
            <CardTitle>Check your inbox</CardTitle>
            <CardDescription>
              We just sent you a sign-in link. Open it on this device to
              continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-center text-sm text-muted-foreground">
            Didn&apos;t get it? Check spam, or{' '}
            <Link href="/login" className="text-primary hover:underline">
              try again
            </Link>
            .
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
