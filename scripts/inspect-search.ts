import { config as loadEnv } from 'dotenv'
import { Client } from 'pg'

loadEnv({ path: '.env.local' })
loadEnv({ path: '.env' })

const searchId = process.argv[2]
if (!searchId) {
  console.error('usage: tsx scripts/inspect-search.ts <searchId>')
  process.exit(1)
}

async function main() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  })
  await client.connect()

  const search = await client.query(
    `select id, keyword, location, status, result_count, created_at
       from searches where id = $1`,
    [searchId],
  )
  if (search.rowCount === 0) {
    console.log('No search row with that id.')
    await client.end()
    return
  }
  console.log('SEARCH:', search.rows[0])

  const rows = await client.query(
    `select sr.rank, b.name, b.category, b.address, b.phone, b.website,
            b.rating, b.user_rating_count, b.google_maps_uri
       from search_results sr
       join businesses b on b.id = sr.business_id
      where sr.search_id = $1
      order by sr.rank`,
    [searchId],
  )
  console.log(`\n${rows.rowCount} business(es) attached to this search:\n`)
  for (const r of rows.rows) {
    console.log(
      ` ${r.rank}. ${r.name} ` +
        `${r.rating ? `★${r.rating} (${r.user_rating_count ?? 0})` : ''}`,
    )
    console.log(`     ${r.category ?? '-'} | ${r.address ?? '-'}`)
    console.log(`     phone: ${r.phone ?? '-'} | website: ${r.website ?? '-'}`)
    console.log(`     maps: ${r.google_maps_uri ?? '-'}`)
    console.log('')
  }

  await client.end()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
