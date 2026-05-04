import { NextResponse, type NextRequest } from 'next/server'

// Auth.js v5 database sessions cannot be validated in edge middleware
// (DrizzleAdapter needs node + pg). We do a cheap cookie-presence check here
// and let the DAL (verifySession) do the real validation server-side.

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/searches',
  '/businesses',
  '/onboarding',
]

const SESSION_COOKIE_NAMES = [
  'authjs.session-token',
  '__Secure-authjs.session-token',
]

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  )
  if (!isProtected) return NextResponse.next()

  const hasSession = SESSION_COOKIE_NAMES.some((name) =>
    req.cookies.has(name),
  )
  if (hasSession) return NextResponse.next()

  const loginUrl = req.nextUrl.clone()
  loginUrl.pathname = '/login'
  loginUrl.search = ''
  loginUrl.searchParams.set('callbackUrl', pathname)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/searches/:path*',
    '/businesses/:path*',
    '/onboarding/:path*',
  ],
}
