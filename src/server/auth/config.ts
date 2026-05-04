import { type NextAuthConfig } from 'next-auth'
import Resend from 'next-auth/providers/resend'
import { DrizzleAdapter } from '@auth/drizzle-adapter'
import { Resend as ResendClient } from 'resend'
import { db } from '@/server/db'
import {
  users,
  accounts,
  sessions,
  verificationTokens,
} from '@/server/db/schema'
import { env } from '@/env'

const isDev = process.env.NODE_ENV !== 'production'
const resendClient = env.RESEND_API_KEY
  ? new ResendClient(env.RESEND_API_KEY)
  : null

function magicLinkEmailHtml(url: string): string {
  return `<!doctype html>
<html><body style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;max-width:520px;margin:32px auto;padding:24px;color:#0f172a">
  <h2 style="margin:0 0 12px">Sign in to GeoLead AI</h2>
  <p style="margin:0 0 24px;color:#475569">Click the button below to sign in. This link expires in 24 hours.</p>
  <p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;padding:12px 20px;background:#0f172a;color:#ffffff;border-radius:6px;text-decoration:none;font-weight:600">Sign in</a></p>
  <p style="margin:0 0 8px;color:#64748b;font-size:13px">Or paste this link in your browser:</p>
  <p style="margin:0;color:#64748b;font-size:13px;word-break:break-all">${url}</p>
</body></html>`
}

export const authConfig: NextAuthConfig = {
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: 'database' },
  providers: [
    Resend({
      apiKey: env.RESEND_API_KEY,
      from: env.RESEND_FROM,
      async sendVerificationRequest({ identifier, url, provider }) {
        // Dev: always print the link so you can sign in as ANY email without
        // needing a deliverable inbox (Resend's sandbox sender only delivers
        // to your Resend account email).
        if (isDev) {
          console.log(
            '\n' +
              '┌──────────────────────────────────────────────────────────────\n' +
              `│ 📧 Magic link for ${identifier}\n` +
              `│ 🔗 ${url}\n` +
              '└──────────────────────────────────────────────────────────────\n',
          )
        }

        if (!resendClient) {
          if (isDev) return // dev: console link is enough
          throw new Error('RESEND_API_KEY is not configured')
        }

        try {
          const { error } = await resendClient.emails.send({
            from: provider.from!,
            to: identifier,
            subject: 'Sign in to GeoLead AI',
            text: `Sign in to GeoLead AI:\n\n${url}\n\nThis link expires in 24 hours.\n`,
            html: magicLinkEmailHtml(url),
          })
          if (error) throw new Error(error.message)
        } catch (err) {
          // In dev, swallow send failures — the link is already in your
          // terminal. In prod, surface the error.
          if (isDev) {
            console.warn(
              '  (Resend send failed; use the link above) ',
              err instanceof Error ? err.message : err,
            )
            return
          }
          throw err
        }
      },
    }),
  ],
  pages: {
    signIn: '/login',
    verifyRequest: '/login/check-email',
  },
  trustHost: true,
  secret: env.AUTH_SECRET,
}
