import { config as loadEnv } from 'dotenv'
import { Client } from 'pg'

loadEnv({ path: '.env.local' })
loadEnv({ path: '.env' })

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  })
  await client.connect()

  const before = await client.query<{ n: string }>(
    `select count(*)::text as n from businesses`,
  )
  console.log(`businesses before: ${before.rows[0].n}`)

  // Phantom rows produced when extractDetail picked up the search-results
  // header instead of a place panel. Cascade deletes wipe child rows
  // (search_results, contacts, features, scores, insights, outreach_logs).
  const del = await client.query(
    `delete from businesses
       where name = 'Results'
          or name ~* '^\\d+\\s*result'
          or name = ''`,
  )
  console.log(`phantom rows deleted: ${del.rowCount}`)

  const after = await client.query<{ n: string }>(
    `select count(*)::text as n from businesses`,
  )
  console.log(`businesses after: ${after.rows[0].n}`)

  await client.end()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
