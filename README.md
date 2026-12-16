# Influ Market

Influ Market is a Next.js marketplace for creators and brands. The app uses TypeScript, Tailwind CSS, React Hook Form, and Zod.

## Local setup

1. Create a Neon PostgreSQL project and copy its connection string.
2. Copy `.env.example` to `.env.local` and set:
   - `DATABASE_URL` to the Neon connection string.
   - `BETTER_AUTH_SECRET` to a random secret with at least 32 characters.
   - `BETTER_AUTH_URL` to the app origin, such as `http://localhost:3000`.
   - `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` to the Google OAuth web application credentials.
   - `OAUTH_TOKEN_ENCRYPTION_KEY` to a random secret with at least 32 characters for encrypting connected social-account tokens.
3. Install dependencies with `npm install`.
4. Apply the schema with `npm run db:migrate`.
5. Start the app with `npm run dev`.

The development server uses port `3000` and exits with an error if that port is already occupied instead of silently switching to another port.

Keep actual credentials in `.env.local`; never add them to source control or paste them into chat. `npm run db:generate` creates a migration when the Drizzle schema changes. The command needs a `DATABASE_URL` environment variable, but generation does not connect to the database.

## Backend status

- Email/password sign-up and sign-in use Better Auth.
- Google OAuth sign-up and sign-in use the configured `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
- User accounts, accepted account terms, creator and brand profile details, social links and their public visibility settings, profile photos, and featured video links are saved to Neon through authenticated APIs. Creators can hide or restore a social account from the influencer dashboard without disconnecting it. Browser storage is used only to recover an unsaved legacy creator draft; saved profiles are loaded from the database.
- Influencer email and Google sign-up create an account and open the creator dashboard. Creators then use the dashboard to create a public profile with their contact details, bio, category, social profiles, and profile photo.
- Creators can keep their profile private from hiring-team discovery and make it public later from the influencer dashboard. Private profiles are hidden from discovery, direct public pages, profile images, and new conversation requests.
- Creators use `/influencer/dashboard` to manage their own profile and messages; hiring accounts use `/brand/dashboard` for creator discovery and their separate inbox.
- Influencers and hiring teams can permanently delete their own accounts from their dashboards; associated profile, social, conversation, and message records are removed by database cascades.
- Creator conversations and messages are persisted in Neon. Conversation and message APIs verify account ownership before allowing access.
- Creators can connect YouTube using read-only Google OAuth from the profile editor without entering a channel link first. After authorization, the app uses a channel returned for the connected Google account to populate the creator's YouTube handle and canonical channel link; verified metrics can then be fetched for that channel. OAuth tokens are encrypted before storage. Engagement across platforms is calculated as average likes divided by average views; it is unavailable when either value is missing or average views are zero. Linking Meta or TikTok accounts and synchronizing their metrics are not implemented yet.
- Creator profile photos (JPG, PNG, or WebP up to 2 MB) are saved with the creator profile. Google account photos are not used as creator profile photos; external object storage is not configured.
- Creator access is currently a demo toggle persisted on the hiring account; it does not process a real payment.

Google OAuth requires both app callback URLs (`{BETTER_AUTH_URL}/api/auth/callback/google` and `{BETTER_AUTH_URL}/api/youtube/callback`) in the Google OAuth client configuration. Enable the YouTube Data API v3 and add its read-only scope to the OAuth consent screen. Object-storage environment variables in `.env.example` remain placeholders for future integrations.
