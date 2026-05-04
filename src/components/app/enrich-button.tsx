'use client'
import { useTransition } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { enrichBusinessAction } from '@/app/(app)/businesses/[id]/actions'

export function EnrichButton({ businessId }: { businessId: string }) {
  const [pending, startTransition] = useTransition()
  return (
    <Button
      type="button"
      onClick={() =>
        startTransition(() => {
          enrichBusinessAction(businessId)
        })
      }
      disabled={pending}
    >
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Sparkles className="h-4 w-4" />
      )}
      {pending ? 'Enriching…' : 'Enrich now'}
    </Button>
  )
}
