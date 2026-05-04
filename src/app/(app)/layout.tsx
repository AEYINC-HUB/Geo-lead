import { redirect } from 'next/navigation'
import { Sidebar } from '@/components/app/sidebar'
import { signOut } from '@/server/auth'
import { currentOrg, verifySession } from '@/server/dal'

async function signOutAction() {
  'use server'
  await signOut({ redirectTo: '/' })
  redirect('/')
}

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await verifySession()
  const org = await currentOrg()
  return (
    <div className="flex min-h-screen">
      <Sidebar
        orgName={org.name}
        email={session.email}
        signOutAction={signOutAction}
      />
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  )
}
