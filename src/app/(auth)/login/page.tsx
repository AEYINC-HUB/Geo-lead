import Link from 'next/link'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { signIn } from '@/server/auth'
import { auth } from '@/server/auth'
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
import { MapPin } from 'lucide-react'

async function loginAction(formData: FormData) {
  'use server'
  const parsed = z
    .object({
      email: z.string().email(),
      callbackUrl: z.string().optional(),
    })
    .safeParse({
      email: formData.get('email'),
      callbackUrl: formData.get('callbackUrl'),
    })
  if (!parsed.success) {
    redirect('/login?error=invalid')
  }
  await signIn('resend', {
    email: parsed.data.email,
    redirectTo: parsed.data.callbackUrl || '/onboarding',
  })
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>
}) {
  const session = await auth()
  if (session?.user) redirect('/dashboard')
  const sp = await searchParams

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
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              We&apos;ll email you a magic link. No password.
            </CardDescription>
          </CardHeader>
          <form action={loginAction}>
            <CardContent className="space-y-4">
              {sp.error ? (
                <p className="text-sm text-destructive">
                  Something went wrong. Check your email and try again.
                </p>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="email">Work email</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@company.com"
                />
              </div>
              <input
                type="hidden"
                name="callbackUrl"
                value={sp.callbackUrl ?? '/onboarding'}
              />
            </CardContent>
            <CardFooter className="flex flex-col gap-2">
              <Button type="submit" className="w-full">
                Email me a magic link
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                By continuing you agree to our terms.
              </p>
            </CardFooter>
          </form>
        </Card>
      </div>
    </main>
  )
}
