import { config as loadEnv } from 'dotenv'
import { Client } from 'pg'

loadEnv({ path: '.env.local' })
loadEnv({ path: '.env' })

const url = process.env.DATABASE_URL!
const client = new Client({
  connectionString: url,
  ssl: { rejectUnauthorized: false },
})

async function main() {
  await client.connect()

  const tables = await client.query<{ table_name: string }>(
    `select table_name from information_schema.tables where table_schema='public' order by table_name`,
  )
  console.log('public tables:', tables.rows.map((r) => r.table_name).join(', '))

  for (const { table_name } of tables.rows) {
    try {
      const r = await client.query(`select count(*)::int as n from "${table_name}"`)
      console.log(`  ${table_name}: ${r.rows[0].n} rows`)
    } catch (err) {
      console.log(`  ${table_name}: <error: ${(err as Error).message}>`)
    }
  }

  await client.end()
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
