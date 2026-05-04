'use client'
import { useState, useTransition } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { logCopiedOutreach } from '@/app/(app)/businesses/[id]/actions'

export function CopyButton({
  businessId,
  channel,
  subject,
  text,
}: {
  businessId: string
  channel: 'email' | 'whatsapp'
  subject?: string
  text: string
}) {
  const [copied, setCopied] = useState(false)
  const [, startTransition] = useTransition()

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // best-effort; still log
    }
    startTransition(() => {
      logCopiedOutreach({ businessId, channel, subject, message: text })
    })
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleClick}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          Copy
        </>
      )}
    </Button>
  )
}
