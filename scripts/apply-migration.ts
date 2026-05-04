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

  const before = await client.query<{ table_name: string }>(
    `select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
  )
  console.log(
    `Existing public tables (${before.rowCount}):`,
    before.rows.map((r) => r.table_name).join(', ') || '(none)',
  )

  const dir = join(process.cwd(), 'drizzle')
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort()
  if (files.length === 0) {
    throw new Error(`No .sql files found in ${dir}`)
  }

  for (const file of files) {
    const path = join(dir, file)
    const sql = readFileSync(path, 'utf8')
    console.log(`\nApplying ${file} ...`)

    // Each statement is separated by --> statement-breakpoint
    const statements = sql
      .split(/-->\s*statement-breakpoint/g)
      .map((s) => s.trim())
      .filter(Boolean)

    for (const stmt of statements) {
      try {
        await client.query(stmt)
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        // Skip "already exists" — make this idempotent for re-runs
        if (/already exists/i.test(msg)) {
          console.log(`  • skipped (already exists)`)
          continue
        }
        console.error(`  ✗ failed:`, msg)
        console.error(`  statement preview:`, stmt.slice(0, 120))
        throw err
      }
    }
  }

  const after = await client.query<{ table_name: string }>(
    `select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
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
