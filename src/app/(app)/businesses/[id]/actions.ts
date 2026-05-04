'use server'
import { revalidatePath } from 'next/cache'
import { eq } from 'drizzle-orm'
import { db } from '@/server/db'
import { businesses, outreachLogs } from '@/server/db/schema'
import { currentOrg } from '@/server/dal'
import { enrichBusiness } from '@/server/services/enrichment'

async function assertOrgOwnsBusiness(businessId: string) {
  const org = await currentOrg()
  const [b] = await db
    .select({ id: businesses.id, orgId: businesses.orgId })
    .from(businesses)
    .where(eq(businesses.id, businessId))
    .limit(1)
  if (!b || b.orgId !== org.id) {
    throw new Error('not found')
  }
}

export async function enrichBusinessAction(businessId: string) {
  await assertOrgOwnsBusiness(businessId)
  await enrichBusiness(businessId)
  revalidatePath(`/businesses/${businessId}`)
  revalidatePath('/businesses')
}

export async function logCopiedOutreach({
  businessId,
  channel,
  subject,
  message,
}: {
  businessId: string
  channel: 'email' | 'whatsapp'
  subject?: string
  message: string
}) {
  await assertOrgOwnsBusiness(businessId)
  await db.insert(outreachLogs).values({
    businessId,
    channel,
    subject: subject ?? null,
    message,
    status: 'copied',
  })
  revalidatePath(`/businesses/${businessId}`)
}
