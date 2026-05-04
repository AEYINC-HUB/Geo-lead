ALTER TABLE "businesses" ADD COLUMN "types" jsonb DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "google_maps_uri" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "plus_code" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "price_level" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "rating" real;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "user_rating_count" integer;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "opening_hours" jsonb;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "temporarily_closed" boolean DEFAULT false NOT NULL;