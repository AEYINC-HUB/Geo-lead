import { NextResponse, type NextRequest } from 'next/server'
import { env } from '@/env'
import { completeJob, failJob, fetchEnrichBatch } from '@/server/queue'
import { enrichBusiness } from '@/server/services/enrichment'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  const auth = req.headers.get('authorization') ?? ''
  if (auth !== `Bearer ${env.CRON_SECRET}`) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  const jobs = await fetchEnrichBatch(10)
  const results: Array<{ businessId: string; ok: boolean; error?: string }> =
    []

  for (const job of jobs) {
    const data = job.data as { businessId: string }
    try {
      await enrichBusiness(data.businessId)
      await completeJob(job.id)
      results.push({ businessId: data.businessId, ok: true })
    } catch (err) {
      await failJob(job.id, err)
      results.push({
        businessId: data.businessId,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }

  return NextResponse.json({ processed: jobs.length, results })
}

export const GET = POST
