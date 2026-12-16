import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { authorizeAdmin } from "@/lib/admin";
import { getConfiguredSubscriptionPackages } from "@/lib/configured-subscription-packages";
import { getDatabase } from "@/lib/db";
import { getSubscriptionPackage } from "@/lib/subscription-packages";

const packageActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_enabled"),
    packageId: z.string(),
    enabled: z.boolean(),
  }),
  z.object({
    action: z.literal("update_values"),
    packageId: z.string(),
    amount: z.number().int().min(1).max(1_000_000),
    durationDays: z.number().int().min(1).max(3_650),
    profileLimit: z.number().int().min(1).max(10_000),
  }),
]);

export async function GET(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  const packages = await getConfiguredSubscriptionPackages();
  return NextResponse.json({ packages }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = packageActionSchema.safeParse(body);
  const defaultPackage = parsed.success ? getSubscriptionPackage(parsed.data.packageId) : undefined;
  if (!parsed.success || !defaultPackage) {
    return NextResponse.json({ error: "Choose a valid subscription package." }, { status: 400 });
  }

  const actor = authorization.session.user;
  let result;
  try {
    if (parsed.data.action === "set_enabled") {
      result = await getDatabase().execute(sql<{ packageId: string; enabled: boolean }>`
        WITH updated_package AS (
          INSERT INTO subscription_package_settings (
            package_id, enabled, amount, duration_days, profile_limit, updated_by, updated_at
          )
          VALUES (
            ${parsed.data.packageId},
            ${parsed.data.enabled},
            ${defaultPackage.amount},
            ${defaultPackage.durationDays},
            ${defaultPackage.profileLimit},
            ${actor.id},
            now()
          )
          ON CONFLICT (package_id) DO UPDATE SET
            enabled = EXCLUDED.enabled,
            updated_by = EXCLUDED.updated_by,
            updated_at = now()
          RETURNING package_id, enabled
        ),
        inserted_activity AS (
          INSERT INTO admin_activity_logs (actor_user_id, actor_email, action, details)
          SELECT
            ${actor.id},
            ${actor.email},
            ${parsed.data.enabled ? "subscription_package_enabled" : "subscription_package_disabled"},
            jsonb_build_object('packageId', package_id, 'enabled', enabled)
          FROM updated_package
          RETURNING id
        )
        SELECT package_id AS "packageId", enabled FROM updated_package
      `);
    } else {
      result = await getDatabase().execute(sql<{ packageId: string }>`
        WITH updated_package AS (
          INSERT INTO subscription_package_settings (
            package_id, enabled, amount, duration_days, profile_limit, updated_by, updated_at
          )
          VALUES (
            ${parsed.data.packageId},
            true,
            ${parsed.data.amount},
            ${parsed.data.durationDays},
            ${parsed.data.profileLimit},
            ${actor.id},
            now()
          )
          ON CONFLICT (package_id) DO UPDATE SET
            amount = EXCLUDED.amount,
            duration_days = EXCLUDED.duration_days,
            profile_limit = EXCLUDED.profile_limit,
            updated_by = EXCLUDED.updated_by,
            updated_at = now()
          RETURNING package_id, amount, duration_days, profile_limit
        ),
        inserted_activity AS (
          INSERT INTO admin_activity_logs (actor_user_id, actor_email, action, details)
          SELECT
            ${actor.id},
            ${actor.email},
            'subscription_package_updated',
            jsonb_build_object(
              'packageId', package_id,
              'amount', amount,
              'durationDays', duration_days,
              'profileLimit', profile_limit
            )
          FROM updated_package
          RETURNING id
        )
        SELECT package_id AS "packageId" FROM updated_package
      `);
    }
  } catch (error) {
    console.error("Could not update subscription package settings.", error);
    return NextResponse.json({ error: "Package settings could not be updated." }, { status: 500 });
  }

  if (!result.rows[0]) {
    return NextResponse.json({ error: "Package settings could not be updated." }, { status: 500 });
  }
  return NextResponse.json(
    parsed.data.action === "set_enabled"
      ? { enabled: (result.rows[0] as { enabled: boolean }).enabled }
      : { updated: true },
  );
}
