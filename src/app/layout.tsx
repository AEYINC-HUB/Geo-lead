import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'GeoLead AI',
  description: 'Local lead generation: search, score, and draft outreach.',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  )
}
