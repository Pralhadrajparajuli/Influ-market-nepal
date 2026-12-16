import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeAdmin } from "@/lib/admin";
import { getDatabase } from "@/lib/db";
import { platformSettings } from "@/lib/db/schema";

const settingsSchema = z.object({
  registrationsEnabled: z.boolean(),
});

export async function GET(request: Request) {
  const authorization = await authorizeAdmin(request);
  if ("error" in authorization) return authorization.error;

  const [registrationSetting] = await getDatabase()
    .select({ enabled: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, "registrations_enabled"))
    .limit(1);
  return NextResponse.json({
    registrationsEnabled: registrationSetting?.enabled !== false,
  }, { headers: { "Cache-Control": "no-store" } });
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
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Platform setting is invalid." }, { status: 400 });
  }

  const updated = await getDatabase().execute(sql<{ key: string }>`
    WITH updated_setting AS (
      INSERT INTO platform_settings (key, value, updated_by, updated_at)
      VALUES (
        'registrations_enabled',
        to_jsonb(${parsed.data.registrationsEnabled}),
        ${authorization.session.user.id},
        now()
      )
      ON CONFLICT (key) DO UPDATE SET
        value = EXCLUDED.value,
        updated_by = EXCLUDED.updated_by,
        updated_at = now()
      RETURNING key
    ),
    inserted_activity AS (
      INSERT INTO admin_activity_logs (actor_user_id, actor_email, action, details)
      SELECT
        ${authorization.session.user.id},
        ${authorization.session.user.email},
        'registration_setting_updated',
        jsonb_build_object('enabled', ${parsed.data.registrationsEnabled})
      FROM updated_setting
      RETURNING id
    )
    SELECT key FROM updated_setting
  `);
  if (!updated.rows[0]) {
    return NextResponse.json({ error: "Platform setting could not be updated." }, { status: 500 });
  }
  return NextResponse.json({ registrationsEnabled: parsed.data.registrationsEnabled });
}
