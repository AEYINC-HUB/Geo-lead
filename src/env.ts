import { z } from 'zod'

const skip =
  process.env.SKIP_ENV_VALIDATION === '1' ||
  process.env.SKIP_ENV_VALIDATION === 'true'

const schema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 chars'),
  AUTH_URL: z.string().url().optional(),
  RESEND_API_KEY: z.string().min(1),
  RESEND_FROM: z.string().min(3),
  // Optional at boot — the Places service throws a clear error if a search
  // is attempted while this is empty. Lets the app run end-to-end (login,
  // onboarding, dashboard) before you have a key.
  GOOGLE_PLACES_API_KEY: z.string().default(''),
  // Optional: Hunter.io API key for domain → email lookup during enrichment.
  // Leave empty to disable; cheerio-extracted emails still flow normally.
  HUNTER_API_KEY: z.string().default(''),
  CRON_SECRET: z.string().min(16),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
})

export type Env = z.infer<typeof schema>

function load(): Env {
  if (skip) {
    return process.env as unknown as Env
  }
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    console.error(
      '❌ Invalid environment variables:\n',
      JSON.stringify(parsed.error.flatten().fieldErrors, null, 2),
    )
    throw new Error('Invalid environment variables')
  }
  return parsed.data
}

export const env: Env = load()
