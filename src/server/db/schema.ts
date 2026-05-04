import {
  pgTable,
  text,
  timestamp,
  integer,
  primaryKey,
  uniqueIndex,
  boolean,
  real,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import type { AdapterAccountType } from 'next-auth/adapters'

// ---------------------------------------------------------------------------
// Auth.js v5 tables
// IMPORTANT: object property names for the `accounts` OAuth columns must be
// snake_case (refresh_token, access_token, expires_at, id_token,
// session_state, token_type) so DrizzleAdapter type-checks.
// ---------------------------------------------------------------------------

export const users = pgTable('users', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text('name'),
  email: text('email').unique(),
  emailVerified: timestamp('email_verified', { mode: 'date' }),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const accounts = pgTable(
  'accounts',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').$type<AdapterAccountType>().notNull(),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    refresh_token: text('refresh_token'),
    access_token: text('access_token'),
    expires_at: integer('expires_at'),
    token_type: text('token_type'),
    scope: text('scope'),
    id_token: text('id_token'),
    session_state: text('session_state'),
  },
  (a) => ({
    pk: primaryKey({ columns: [a.provider, a.providerAccountId] }),
  }),
)

export const sessions = pgTable('sessions', {
  sessionToken: text('session_token').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  expires: timestamp('expires', { mode: 'date' }).notNull(),
})

export const verificationTokens = pgTable(
  'verification_tokens',
  {
    identifier: text('identifier').notNull(),
    token: text('token').notNull(),
    expires: timestamp('expires', { mode: 'date' }).notNull(),
  },
  (vt) => ({
    pk: primaryKey({ columns: [vt.identifier, vt.token] }),
  }),
)

// ---------------------------------------------------------------------------
// Multi-tenant: orgs + memberships
// ---------------------------------------------------------------------------

export const orgs = pgTable('orgs', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const memberships = pgTable(
  'memberships',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'admin', 'member'] })
      .notNull()
      .default('member'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (m) => ({
    pk: primaryKey({ columns: [m.userId, m.orgId] }),
  }),
)

// ---------------------------------------------------------------------------
// Domain: searches, businesses, search_results
// ---------------------------------------------------------------------------

export const searches = pgTable(
  'searches',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    keyword: text('keyword').notNull(),
    // Free-text label. Optional once viewport is the source of truth.
    location: text('location').notNull().default(''),
    // Viewport center + zoom that the user picked on the map. We hand this
    // to Google Maps as `/@lat,lng,zoomZ` so results come from that area.
    lat: real('lat'),
    lng: real('lng'),
    zoom: real('zoom'),
    status: text('status', {
      enum: ['pending', 'running', 'done', 'failed'],
    })
      .notNull()
      .default('pending'),
    resultCount: integer('result_count').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (s) => ({
    byOrg: index('searches_org_idx').on(s.orgId),
  }),
)

export type OpeningHours = {
  weekdayDescriptions: string[] // e.g. ["Monday: 9 AM–6 PM", ...]
  openNow?: boolean | null
}

export const businesses = pgTable(
  'businesses',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    orgId: text('org_id')
      .notNull()
      .references(() => orgs.id, { onDelete: 'cascade' }),
    placeId: text('place_id').notNull(),
    name: text('name').notNull(),
    category: text('category'),
    types: jsonb('types').$type<string[]>().default([]),
    address: text('address'),
    lat: real('lat'),
    lng: real('lng'),
    phone: text('phone'),
    website: text('website'),
    googleMapsUri: text('google_maps_uri'),
    plusCode: text('plus_code'),
    priceLevel: text('price_level'),
    rating: real('rating'),
    userRatingCount: integer('user_rating_count'),
    openingHours: jsonb('opening_hours').$type<OpeningHours | null>(),
    temporarilyClosed: boolean('temporarily_closed').notNull().default(false),
    placesRefreshedAt: timestamp('places_refreshed_at'),
    enrichmentStatus: text('enrichment_status', {
      enum: ['pending', 'queued', 'running', 'done', 'failed'],
    })
      .notNull()
      .default('pending'),
    enrichedAt: timestamp('enriched_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (b) => ({
    uqOrgPlace: uniqueIndex('businesses_org_place_uq').on(b.orgId, b.placeId),
    byOrg: index('businesses_org_idx').on(b.orgId),
  }),
)

export const searchResults = pgTable(
  'search_results',
  {
    searchId: text('search_id')
      .notNull()
      .references(() => searches.id, { onDelete: 'cascade' }),
    businessId: text('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    rank: integer('rank').notNull(),
  },
  (sr) => ({
    pk: primaryKey({ columns: [sr.searchId, sr.businessId] }),
  }),
)

// ---------------------------------------------------------------------------
// Contacts, features, insights, scores, outreach
// ---------------------------------------------------------------------------

export const contacts = pgTable(
  'contacts',
  {
    id: text('id')
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    businessId: text('business_id')
      .notNull()
      .references(() => businesses.id, { onDelete: 'cascade' }),
    email: text('email'),
    phone: text('phone'),
    source: text('source', {
      enum: ['places', 'scraped', 'manual', 'finder'],
    }).notNull(),
    // Populated when source === 'finder' (Hunter.io / Anymail Finder).
    confidence: integer('confidence'),
    firstName: text('first_name'),
    lastName: text('last_name'),
    position: text('position'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (c) => ({
    uqBusEmail: uniqueIndex('contacts_business_email_uq').on(
      c.businessId,
      c.email,
    ),
  }),
)

export const features = pgTable('features', {
  businessId: text('business_id')
    .primaryKey()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  hasWebsite: boolean('has_website').notNull().default(false),
  hasBooking: boolean('has_booking').notNull().default(false),
  hasWhatsapp: boolean('has_whatsapp').notNull().default(false),
  hasContactForm: boolean('has_contact_form').notNull().default(false),
  mobileFriendly: boolean('mobile_friendly').notNull().default(false),
  socials: jsonb('socials').$type<Record<string, string>>().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const insights = pgTable('insights', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  businessId: text('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  code: text('code').notNull(),
  insightText: text('insight_text').notNull(),
  severity: text('severity', { enum: ['low', 'medium', 'high'] }).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const scores = pgTable('scores', {
  businessId: text('business_id')
    .primaryKey()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  score: integer('score').notNull().default(0),
  priority: text('priority', { enum: ['low', 'medium', 'high'] })
    .notNull()
    .default('low'),
  breakdown: jsonb('breakdown').$type<Record<string, number>>().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
})

export const outreachLogs = pgTable('outreach_logs', {
  id: text('id')
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  businessId: text('business_id')
    .notNull()
    .references(() => businesses.id, { onDelete: 'cascade' }),
  channel: text('channel', { enum: ['email', 'whatsapp'] }).notNull(),
  subject: text('subject'),
  message: text('message').notNull(),
  status: text('status', {
    enum: ['draft', 'copied', 'sent', 'failed'],
  })
    .notNull()
    .default('draft'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})
