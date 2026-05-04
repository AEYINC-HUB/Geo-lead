import 'server-only'
import PgBoss from 'pg-boss'
import { env } from '@/env'

const ENRICH_QUEUE = 'enrich-business'

const globalForBoss = globalThis as unknown as { __boss?: PgBoss }

async function getBoss(): Promise<PgBoss> {
  if (globalForBoss.__boss) return globalForBoss.__boss
  const boss = new PgBoss({ connectionString: env.DATABASE_URL })
  await boss.start()
  globalForBoss.__boss = boss
  return boss
}

export async function queueEnrich(businessId: string) {
  const boss = await getBoss()
  await boss.send(ENRICH_QUEUE, { businessId }, { singletonKey: businessId })
}

export async function fetchEnrichBatch(limit = 10) {
  const boss = await getBoss()
  const jobs = await boss.fetch<{ businessId: string }>(ENRICH_QUEUE, {
    batchSize: limit,
  })
  return jobs ?? []
}

export async function completeJob(jobId: string) {
  const boss = await getBoss()
  await boss.complete(ENRICH_QUEUE, jobId)
}

export async function failJob(jobId: string, error: unknown) {
  const boss = await getBoss()
  const message = error instanceof Error ? error.message : String(error)
  await boss.fail(ENRICH_QUEUE, jobId, { message })
}

export const QUEUE_NAMES = { ENRICH: ENRICH_QUEUE }
