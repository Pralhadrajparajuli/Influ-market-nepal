ALTER TABLE "brand_profiles" ADD COLUMN "creator_access_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "creator_profiles" ADD COLUMN "terms_accepted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "termsAccepted" boolean DEFAULT false NOT NULL;