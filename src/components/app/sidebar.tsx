'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import {
  Building2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Search,
} from 'lucide-react'

const links = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/searches/new', label: 'New search', icon: Search },
  { href: '/businesses', label: 'Businesses', icon: Building2 },
]

export function Sidebar({
  orgName,
  email,
  signOutAction,
}: {
  orgName: string
  email: string | null
  signOutAction: () => void
}) {
  const path = usePathname()
  return (
    <aside className="sticky top-0 hidden h-screen w-64 flex-col border-r bg-muted/20 md:flex">
      <div className="flex h-16 items-center gap-2 border-b px-4 font-semibold">
        <MapPin className="h-5 w-5 text-primary" />
        GeoLead AI
      </div>

      <div className="px-4 py-3 text-xs text-muted-foreground">
        Workspace
      </div>
      <div className="px-4 pb-3 text-sm font-medium">{orgName}</div>

      <nav className="flex-1 space-y-1 px-2 py-2">
        {links.map((l) => {
          const active =
            path === l.href || path.startsWith(`${l.href}/`)
          const Icon = l.icon
          return (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
              {l.label}
            </Link>
          )
        })}
      </nav>

      <div className="border-t p-3 text-xs">
        <div className="truncate text-muted-foreground">{email}</div>
        <form action={signOutAction} className="mt-2">
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </button>
        </form>
      </div>
    </aside>
  )
}
