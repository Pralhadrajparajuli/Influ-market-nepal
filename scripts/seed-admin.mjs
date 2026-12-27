import { neon } from "@neondatabase/serverless";
import { hashPassword, verifyPassword } from "better-auth/crypto";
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
  SELECT "id", "email", "emailVerified", "role", "status"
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
  const existingUser = matches[0];
  if (existingUser.emailVerified !== true) {
    throw new Error("An unverified account already uses this email. Choose a new admin email or verify that account first.");
  }
  if (existingUser.status !== "active") {
    throw new Error("This account is suspended. Reactivate it before configuring administrator access.");
  }

  const credentialAccounts = await sql`
    SELECT "id", "accountId", "password"
    FROM "account"
    WHERE "userId" = ${existingUser.id}
      AND "providerId" = 'credential'
    LIMIT 1
  `;
  const credentialAccount = credentialAccounts[0];

  if (adminPassword !== undefined && adminPassword !== "") {
    if (adminPassword.length < 8 || adminPassword.length > 128) {
      throw new Error("INITIAL_ADMIN_PASSWORD must be 8-128 characters.");
    }
  } else if (!credentialAccount?.password) {
    throw new Error(
      "This verified account has no email/password credential yet. Set INITIAL_ADMIN_PASSWORD to 8-128 characters and run db:seed-admin again.",
    );
  }

  const needsEmailLowercase = existingUser.email !== adminEmail;
  const needsPromotion = existingUser.role !== "ADMIN";
  let needsPasswordSync = false;
  if (adminPassword) {
    if (!credentialAccount?.password || credentialAccount.accountId !== existingUser.id) {
      needsPasswordSync = true;
    } else {
      needsPasswordSync = !(await verifyPassword({
        hash: credentialAccount.password,
        password: adminPassword,
      }));
    }
  }

  if (!needsPromotion && !needsPasswordSync && !needsEmailLowercase) {
    console.info("This account is already an administrator and its credentials match. No changes were made.");
  } else {
    const passwordHash = needsPasswordSync ? await hashPassword(adminPassword) : null;
    const updated = await sql`
      WITH target_user AS (
        UPDATE "user"
        SET "email" = ${adminEmail},
            "role" = 'ADMIN',
            "updatedAt" = now()
        WHERE "id" = ${existingUser.id}
          AND "emailVerified" = true
          AND "status" = 'active'
        RETURNING "id"
      ),
      updated_credential AS (
        UPDATE "account"
        SET "accountId" = ${existingUser.id},
            "password" = CAST(${passwordHash} AS text),
            "updatedAt" = now()
        WHERE CAST(${needsPasswordSync} AS boolean)
          AND "userId" = (SELECT "id" FROM target_user)
          AND "providerId" = 'credential'
        RETURNING "id"
      ),
      inserted_credential AS (
        INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password")
        SELECT ${randomUUID()}, "id", 'credential', "id", CAST(${passwordHash} AS text)
        FROM target_user
        WHERE CAST(${needsPasswordSync} AS boolean)
          AND NOT EXISTS (SELECT 1 FROM updated_credential)
        RETURNING "id"
      ),
      revoked_sessions AS (
        DELETE FROM "session"
        WHERE "userId" = (SELECT "id" FROM target_user)
        RETURNING "id"
      )
      SELECT "id" FROM target_user
    `;
    if (updated.length !== 1) {
      throw new Error("The account changed before it could be updated. Re-verify it and run the seed command again.");
    }

    if (needsPromotion && needsPasswordSync) {
      console.info("The verified existing account was promoted to ADMIN and its password was synced with INITIAL_ADMIN_PASSWORD.");
    } else if (needsPromotion) {
      console.info("The verified existing account was promoted to ADMIN. Sign in again to start an administrator session.");
    } else {
      console.info("The existing administrator password was updated to match INITIAL_ADMIN_PASSWORD. Sign in at /login/admin.");
    }
  }
}
