import { drizzle } from 'drizzle-orm/node-postgres'
import { Pool } from 'pg'
import { env } from '@/env'
import * as schema from './schema'

const globalForPool = globalThis as unknown as { __pgPool?: Pool }

export const pool =
  globalForPool.__pgPool ??
  new Pool({
    connectionString: env.DATABASE_URL,
    ssl:
      env.DATABASE_URL.includes('localhost') ||
      env.DATABASE_URL.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
    max: 5,
  })

if (process.env.NODE_ENV !== 'production') globalForPool.__pgPool = pool

export const db = drizzle(pool, { schema })
export { schema }
