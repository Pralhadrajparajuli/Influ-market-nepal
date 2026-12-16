CREATE TABLE "billing_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_profile_id" uuid NOT NULL,
	"package_id" text NOT NULL,
	"package_name" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'NPR' NOT NULL,
	"product_code" text NOT NULL,
	"transaction_uuid" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"esewa_reference_id" text,
	"gateway_status" text,
	"verified_at" timestamp with time zone,
	"failure_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brand_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_profile_id" uuid NOT NULL,
	"payment_id" uuid NOT NULL,
	"package_id" text NOT NULL,
	"package_name" text NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'NPR' NOT NULL,
	"transaction_uuid" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"profile_limit" integer NOT NULL,
	"unlocked_profile_count" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brand_subscriptions_payment_id_unique" UNIQUE("payment_id"),
	CONSTRAINT "brand_subscriptions_transaction_uuid_unique" UNIQUE("transaction_uuid")
);
--> statement-breakpoint
CREATE TABLE "subscription_admin_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_user_id" text NOT NULL,
	"brand_profile_id" uuid NOT NULL,
	"subscription_id" uuid,
	"action" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_profile_unlocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subscription_id" uuid NOT NULL,
	"creator_profile_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "unlocked_creator_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand_profile_id" uuid NOT NULL,
	"creator_profile_id" uuid NOT NULL,
	"unlocked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"event_key" text NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"read_at" timestamp with time zone,
	"email_status" text DEFAULT 'pending' NOT NULL,
	"email_claimed_at" timestamp with time zone,
	"email_sent_at" timestamp with time zone,
	"email_attempts" integer DEFAULT 0 NOT NULL,
	"email_last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_brand_profile_id_brand_profiles_id_fk" FOREIGN KEY ("brand_profile_id") REFERENCES "public"."brand_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_subscriptions" ADD CONSTRAINT "brand_subscriptions_brand_profile_id_brand_profiles_id_fk" FOREIGN KEY ("brand_profile_id") REFERENCES "public"."brand_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_subscriptions" ADD CONSTRAINT "brand_subscriptions_payment_id_billing_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."billing_payments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_admin_audit_logs" ADD CONSTRAINT "subscription_admin_audit_logs_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_admin_audit_logs" ADD CONSTRAINT "subscription_admin_audit_logs_brand_profile_id_brand_profiles_id_fk" FOREIGN KEY ("brand_profile_id") REFERENCES "public"."brand_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_admin_audit_logs" ADD CONSTRAINT "subscription_admin_audit_logs_subscription_id_brand_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."brand_subscriptions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_profile_unlocks" ADD CONSTRAINT "subscription_profile_unlocks_subscription_id_brand_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."brand_subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscription_profile_unlocks" ADD CONSTRAINT "subscription_profile_unlocks_creator_profile_id_creator_profiles_id_fk" FOREIGN KEY ("creator_profile_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unlocked_creator_profiles" ADD CONSTRAINT "unlocked_creator_profiles_brand_profile_id_brand_profiles_id_fk" FOREIGN KEY ("brand_profile_id") REFERENCES "public"."brand_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "unlocked_creator_profiles" ADD CONSTRAINT "unlocked_creator_profiles_creator_profile_id_creator_profiles_id_fk" FOREIGN KEY ("creator_profile_id") REFERENCES "public"."creator_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payments_transaction_uuid_idx" ON "billing_payments" USING btree ("transaction_uuid");--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payments_brand_idempotency_idx" ON "billing_payments" USING btree ("brand_profile_id","idempotency_key");--> statement-breakpoint
CREATE INDEX "billing_payments_brand_created_idx" ON "billing_payments" USING btree ("brand_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "billing_payments_status_created_idx" ON "billing_payments" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "brand_subscriptions_brand_status_idx" ON "brand_subscriptions" USING btree ("brand_profile_id","status");--> statement-breakpoint
CREATE INDEX "brand_subscriptions_expires_at_idx" ON "brand_subscriptions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "brand_subscriptions_one_active_per_brand_idx" ON "brand_subscriptions" USING btree ("brand_profile_id") WHERE "brand_subscriptions"."status" = 'active';--> statement-breakpoint
CREATE INDEX "subscription_admin_audit_logs_brand_created_idx" ON "subscription_admin_audit_logs" USING btree ("brand_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "subscription_admin_audit_logs_subscription_idx" ON "subscription_admin_audit_logs" USING btree ("subscription_id");--> statement-breakpoint
CREATE UNIQUE INDEX "subscription_profile_unlocks_subscription_creator_idx" ON "subscription_profile_unlocks" USING btree ("subscription_id","creator_profile_id");--> statement-breakpoint
CREATE INDEX "subscription_profile_unlocks_subscription_idx" ON "subscription_profile_unlocks" USING btree ("subscription_id");--> statement-breakpoint
CREATE UNIQUE INDEX "unlocked_creator_profiles_brand_creator_idx" ON "unlocked_creator_profiles" USING btree ("brand_profile_id","creator_profile_id");--> statement-breakpoint
CREATE INDEX "unlocked_creator_profiles_brand_idx" ON "unlocked_creator_profiles" USING btree ("brand_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "user_notifications_user_event_idx" ON "user_notifications" USING btree ("user_id","event_key");--> statement-breakpoint
CREATE INDEX "user_notifications_user_created_idx" ON "user_notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "user_notifications_email_status_idx" ON "user_notifications" USING btree ("email_status","created_at");