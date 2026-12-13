# Influ Market

Influ Market is a Next.js marketplace for creators and brands. The app uses TypeScript, Tailwind CSS, React Hook Form, and Zod.

## Local setup

1. Create a Neon PostgreSQL project and copy its connection string.
2. Copy `.env.example` to `.env.local` and set:
   - `DATABASE_URL` to the Neon connection string.
   - `BETTER_AUTH_SECRET` to a random secret with at least 32 characters.
   - `BETTER_AUTH_URL` to the app origin, such as `http://localhost:3000`.
   - `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` to the Google OAuth web application credentials.
3. Install dependencies with `npm install`.
4. Apply the schema with `npm run db:migrate`.
5. Start the app with `npm run dev`.

Keep actual credentials in `.env.local`; never add them to source control or paste them into chat. `npm run db:generate` creates a migration when the Drizzle schema changes. The command needs a `DATABASE_URL` environment variable, but generation does not connect to the database.

## Backend status

- Email/password sign-up and sign-in use Better Auth.
- Google OAuth sign-up and sign-in use the configured `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
- Creator and brand registration details are saved to Neon through authenticated profile APIs.
- Social profile URLs entered during creator registration are stored as unverified profile links. Linking Google/YouTube, Meta, or TikTok accounts and synchronizing provider metrics are not implemented yet.
- Profile photo storage is not configured; registration currently informs users that the selected photo is not uploaded.
- Chat persistence and authenticated conversation APIs are not implemented yet.

Google OAuth requires the app callback URL (`{BETTER_AUTH_URL}/api/auth/callback/google`) in the Google OAuth client configuration. Object-storage environment variables in `.env.example` remain placeholders for future integrations.
