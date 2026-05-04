import { config as loadEnv } from 'dotenv'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Client } from 'pg'

loadEnv({ path: '.env.local' })
loadEnv({ path: '.env' })

const url = process.env.DATABASE_URL
if (!url) throw new Error('DATABASE_URL is missing')

async function main() {
  const client = new Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
  })
  await client.connect()

  // 1) Drop all public schema tables — all empty (or only stale magic-link tokens)
  const dropList = await client.query<{ table_name: string }>(
    `select table_name from information_schema.tables where table_schema='public'`,
  )
  const tables = dropList.rows.map((r) => r.table_name)
  if (tables.length > 0) {
    const dropSql = `DROP TABLE IF EXISTS ${tables
      .map((t) => `"${t}"`)
      .join(', ')} CASCADE;`
    console.log(`Dropping ${tables.length} table(s):`, tables.join(', '))
    await client.query(dropSql)
  } else {
    console.log('Public schema is already empty.')
  }

  // 2) Apply generated migrations
  const dir = join(process.cwd(), 'drizzle')
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  for (const file of files) {
    const sql = readFileSync(join(dir, file), 'utf8')
    console.log(`\nApplying ${file} ...`)
    const statements = sql
      .split(/-->\s*statement-breakpoint/g)
      .map((s) => s.trim())
      .filter(Boolean)
    for (const stmt of statements) {
      await client.query(stmt)
    }
    console.log(`  ✓ ${statements.length} statements applied`)
  }

  const after = await client.query<{ table_name: string }>(
    `select table_name from information_schema.tables where table_schema='public' order by table_name`,
  )
  console.log(
    `\nFinal public tables (${after.rowCount}):`,
    after.rows.map((r) => r.table_name).join(', '),
  )

  await client.end()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
