import { betterAuth } from "better-auth";
import { getOAuthState } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { getDatabase } from "./db";
import { authSchema, platformSettings } from "./db/schema";
import { getPublicUserAccessFields } from "./rbac";

function createAuth() {
  const authSecret = process.env.BETTER_AUTH_SECRET;
  if (!authSecret || authSecret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must be configured with at least 32 characters.");
  }

  const baseURL = process.env.BETTER_AUTH_URL;
  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL is required to use the Influ Market backend.");
  }

  const googleClientId = process.env.AUTH_GOOGLE_ID;
  const googleClientSecret = process.env.AUTH_GOOGLE_SECRET;
  if (!googleClientId || !googleClientSecret) {
    throw new Error("AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET are required for Google sign-in.");
  }

  return betterAuth({
    appName: "Influ Market",
    baseURL,
    secret: authSecret,
    database: drizzleAdapter(getDatabase(), { provider: "pg", schema: authSchema }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    socialProviders: {
      google: {
        clientId: googleClientId,
        clientSecret: googleClientSecret,
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const [registrationSetting] = await getDatabase()
              .select({ enabled: platformSettings.value })
              .from(platformSettings)
              .where(eq(platformSettings.key, "registrations_enabled"))
              .limit(1);
            if (registrationSetting?.enabled === false) return false;

            const oauthState = await getOAuthState();
            const accessFields = getPublicUserAccessFields({
              ...user,
              oauthAccountType: oauthState?.accountType ?? oauthState?.role,
            });
            return { data: { ...user, ...accessFields } };
          },
        },
        update: {
          before: async (updatedUser) => {
            if ("role" in updatedUser || "accountType" in updatedUser || "status" in updatedUser) {
              return false;
            }
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const [account] = await getDatabase()
              .select({ status: authSchema.user.status })
              .from(authSchema.user)
              .where(eq(authSchema.user.id, session.userId))
              .limit(1);
            return account?.status === "active";
          },
        },
      },
    },
    user: {
      deleteUser: { enabled: true },
      additionalFields: {
        role: {
          type: ["USER", "ADMIN"],
          required: true,
          defaultValue: "USER",
          input: false,
        },
        accountType: {
          type: ["INFLUENCER", "ADVERTISER"],
          required: true,
          defaultValue: "INFLUENCER",
          input: true,
        },
        status: {
          type: ["active", "suspended"],
          required: true,
          defaultValue: "active",
          input: false,
        },
        termsAccepted: {
          type: "boolean",
          required: false,
          defaultValue: false,
          input: true,
        },
      },
    },
  });
}

let authInstance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  if (!authInstance) authInstance = createAuth();
  return authInstance;
}

export type Auth = ReturnType<typeof createAuth>;
