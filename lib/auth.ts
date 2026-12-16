import { betterAuth } from "better-auth";
import { getOAuthState } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { getDatabase } from "./db";
import { authSchema } from "./db/schema";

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
            const oauthState = await getOAuthState();
            const requestedRole = oauthState?.role;
            if (requestedRole === "influencer" || requestedRole === "brand") {
              return { data: { ...user, role: requestedRole } };
            }
          },
        },
      },
    },
    user: {
      deleteUser: { enabled: true },
      additionalFields: {
        role: {
          type: ["influencer", "brand"],
          required: true,
          defaultValue: "influencer",
          input: true,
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
