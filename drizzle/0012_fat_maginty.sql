ALTER TABLE "billing_payments" ADD COLUMN "payment_method" text DEFAULT 'esewa' NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "gateway_pidx" text;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "gateway_payment_url" text;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "gateway_transaction_id" text;--> statement-breakpoint
ALTER TABLE "brand_subscriptions" ADD COLUMN "payment_method" text DEFAULT 'esewa' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "billing_payments_gateway_pidx_idx" ON "billing_payments" USING btree ("gateway_pidx") WHERE "billing_payments"."gateway_pidx" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_payment_method_check" CHECK ("billing_payments"."payment_method" IN ('esewa', 'khalti'));--> statement-breakpoint
ALTER TABLE "brand_subscriptions" ADD CONSTRAINT "brand_subscriptions_payment_method_check" CHECK ("brand_subscriptions"."payment_method" IN ('esewa', 'khalti'));