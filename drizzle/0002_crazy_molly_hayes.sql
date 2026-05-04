ALTER TABLE "searches" ALTER COLUMN "location" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "searches" ADD COLUMN "lat" real;--> statement-breakpoint
ALTER TABLE "searches" ADD COLUMN "lng" real;--> statement-breakpoint
ALTER TABLE "searches" ADD COLUMN "zoom" real;