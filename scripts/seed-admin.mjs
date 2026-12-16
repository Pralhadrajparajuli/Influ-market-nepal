import { neon } from "@neondatabase/serverless";
import { hashPassword } from "better-auth/crypto";
import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const databaseUrl = process.env.DATABASE_URL;
const adminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;
const adminName = process.env.INITIAL_ADMIN_NAME?.trim() || "Platform Administrator";
if (!databaseUrl || !adminEmail) {
  throw new Error("Set DATABASE_URL and INITIAL_ADMIN_EMAIL before seeding an administrator.");
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
  throw new Error("INITIAL_ADMIN_EMAIL must be a valid email address.");
}

const sql = neon(databaseUrl);
const matches = await sql`
  SELECT "id", "emailVerified", "role"
  FROM "user"
  WHERE lower("email") = ${adminEmail}
  LIMIT 2
`;
if (matches.length > 1) {
  throw new Error("More than one account matches this email. Resolve duplicate accounts before seeding an administrator.");
}

if (matches.length === 0) {
  if (!adminPassword || adminPassword.length < 8 || adminPassword.length > 128) {
    throw new Error("For a new administrator, set INITIAL_ADMIN_PASSWORD to 8-128 characters.");
  }
  if (adminName.length > 100) {
    throw new Error("INITIAL_ADMIN_NAME must be 100 characters or fewer.");
  }

  const userId = randomUUID();
  const passwordHash = await hashPassword(adminPassword);
  const created = await sql`
    WITH new_user AS (
      INSERT INTO "user" (
        "id", "name", "email", "emailVerified", "role", "accountType", "status"
      )
      VALUES (
        ${userId}, ${adminName}, ${adminEmail}, true, 'ADMIN', 'INFLUENCER', 'active'
      )
      RETURNING "id"
    ),
    new_credential AS (
      INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password")
      SELECT ${randomUUID()}, "id", 'credential', "id", ${passwordHash}
      FROM new_user
      RETURNING "userId"
    )
    SELECT "userId" FROM new_credential
  `;

  if (created.length !== 1) {
    throw new Error("The administrator account could not be created.");
  }

  console.info("A new administrator account was created. Sign in with INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD.");
} else {
  if (matches[0].emailVerified !== true) {
    throw new Error("An unverified account already uses this email. Choose a new admin email or verify that account first.");
  }

  if (matches[0].role === "ADMIN") {
    console.info("This account is already an administrator. No changes were made.");
  } else {
    const promoted = await sql`
      WITH promoted AS (
        UPDATE "user"
        SET "role" = 'ADMIN',
            "updatedAt" = now()
        WHERE "id" = ${matches[0].id}
          AND "emailVerified" = true
        RETURNING "id"
      ),
      revoked_sessions AS (
        DELETE FROM "session"
        WHERE "userId" = (SELECT "id" FROM promoted)
        RETURNING "id"
      )
      SELECT "id" FROM promoted
    `;

    if (promoted.length !== 1) {
      throw new Error("The account changed before it could be promoted. Re-verify it and run the seed command again.");
    }

    console.info("The verified existing account was promoted to ADMIN. Sign in again to start an administrator session.");
  }
}
