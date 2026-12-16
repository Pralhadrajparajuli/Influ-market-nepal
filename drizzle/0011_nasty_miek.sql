ALTER TABLE "billing_payments" ADD COLUMN "duration_days" integer;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "profile_limit" integer;--> statement-breakpoint
ALTER TABLE "brand_subscriptions" ADD COLUMN "duration_days" integer;--> statement-breakpoint
ALTER TABLE "subscription_package_settings" ADD COLUMN "amount" integer;--> statement-breakpoint
ALTER TABLE "subscription_package_settings" ADD COLUMN "duration_days" integer;--> statement-breakpoint
ALTER TABLE "subscription_package_settings" ADD COLUMN "profile_limit" integer;--> statement-breakpoint
UPDATE "billing_payments"
SET
	"duration_days" = CASE "package_id" WHEN 'starter' THEN 2 WHEN 'growth' THEN 3 WHEN 'agency' THEN 6 ELSE 1 END,
	"profile_limit" = CASE "package_id" WHEN 'starter' THEN 2 WHEN 'growth' THEN 4 WHEN 'agency' THEN 6 ELSE 1 END;--> statement-breakpoint
UPDATE "brand_subscriptions"
SET "duration_days" = CASE "package_id" WHEN 'starter' THEN 2 WHEN 'growth' THEN 3 WHEN 'agency' THEN 6 ELSE GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("expires_at" - "starts_at")) / 86400)::integer) END;--> statement-breakpoint
UPDATE "subscription_package_settings"
SET
	"amount" = CASE "package_id" WHEN 'starter' THEN 10 WHEN 'growth' THEN 20 WHEN 'agency' THEN 30 ELSE 1 END,
	"duration_days" = CASE "package_id" WHEN 'starter' THEN 2 WHEN 'growth' THEN 3 WHEN 'agency' THEN 6 ELSE 1 END,
	"profile_limit" = CASE "package_id" WHEN 'starter' THEN 2 WHEN 'growth' THEN 4 WHEN 'agency' THEN 6 ELSE 1 END;--> statement-breakpoint
ALTER TABLE "billing_payments" ALTER COLUMN "duration_days" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ALTER COLUMN "profile_limit" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "brand_subscriptions" ALTER COLUMN "duration_days" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_package_settings" ALTER COLUMN "amount" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_package_settings" ALTER COLUMN "duration_days" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "subscription_package_settings" ALTER COLUMN "profile_limit" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_package_snapshot_positive" CHECK ("billing_payments"."amount" > 0 AND "billing_payments"."duration_days" > 0 AND "billing_payments"."profile_limit" > 0);--> statement-breakpoint
ALTER TABLE "brand_subscriptions" ADD CONSTRAINT "brand_subscriptions_duration_days_positive" CHECK ("brand_subscriptions"."duration_days" > 0);--> statement-breakpoint
ALTER TABLE "subscription_package_settings" ADD CONSTRAINT "subscription_package_settings_values_positive" CHECK ("subscription_package_settings"."amount" > 0 AND "subscription_package_settings"."duration_days" > 0 AND "subscription_package_settings"."profile_limit" > 0);