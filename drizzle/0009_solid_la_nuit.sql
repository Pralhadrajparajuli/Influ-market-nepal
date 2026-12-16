CREATE TABLE "admin_activity_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" text,
	"actor_email" text NOT NULL,
	"target_user_id" text,
	"target_user_email" text,
	"action" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "role" SET DEFAULT 'USER';--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "accountType" text DEFAULT 'INFLUENCER' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "status" text DEFAULT 'active' NOT NULL;--> statement-breakpoint
UPDATE "user"
SET "accountType" = CASE
	WHEN lower("role") IN ('brand', 'advertiser') THEN 'ADVERTISER'
	ELSE 'INFLUENCER'
END;--> statement-breakpoint
UPDATE "user" SET "role" = 'USER';--> statement-breakpoint
ALTER TABLE "admin_activity_logs" ADD CONSTRAINT "admin_activity_logs_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_activity_logs" ADD CONSTRAINT "admin_activity_logs_target_user_id_user_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_activity_logs_actor_created_idx" ON "admin_activity_logs" USING btree ("actor_user_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_activity_logs_target_created_idx" ON "admin_activity_logs" USING btree ("target_user_id","created_at");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK ("user"."role" IN ('ADMIN', 'USER'));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_account_type_check" CHECK ("user"."accountType" IN ('INFLUENCER', 'ADVERTISER'));--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_status_check" CHECK ("user"."status" IN ('active', 'suspended'));