# Influ Market

Influ Market is a Next.js marketplace for creators and brands. The app uses TypeScript, Tailwind CSS, React Hook Form, and Zod.

## Local setup

1. Create a Neon PostgreSQL project and copy its connection string.
2. Copy `.env.example` to `.env.local` and set:
   - `DATABASE_URL` to the Neon connection string.
   - `BETTER_AUTH_SECRET` to a random secret with at least 32 characters.
   - `BETTER_AUTH_URL` to the app origin, such as `http://localhost:3000`.
   - `APP_URL` to the public app origin used for eSewa callbacks.
   - `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` to the Google OAuth web application credentials.
   - `OAUTH_TOKEN_ENCRYPTION_KEY` to a random secret with at least 32 characters for encrypting connected social-account tokens.
   - `ESEWA_ENV=sandbox`, `ESEWA_PRODUCT_CODE=EPAYTEST`, and `ESEWA_SECRET_KEY` from eSewa's official sandbox documentation to enable checkout.
   - `RESEND_API_KEY` and a verified `EMAIL_FROM` address to deliver notification emails.
   - `ADMIN_EMAILS` as a comma-separated allowlist of administrator email addresses, and `CRON_SECRET` as a strong random secret.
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
- Brand subscriptions use the Starter (NPR 10, 2 days, 2 unique profiles), Growth (NPR 20, 3 days, 4 unique profiles), and Agency (NPR 30, 6 days, 6 unique profiles) packages. Growth is marked Most Popular. Package details are defined once in the server/client-shared catalogue; the server does not trust submitted prices or limits.
- eSewa checkout uses the official ePay v2 sandbox/production endpoints. A package activates only after the signed eSewa callback is checked and the backend confirms the matching transaction status, product code, UUID, and amount with eSewa's status API. Pending, failed, cancelled, and unverified payments never grant access. Checkout form signatures and merchant keys stay on the server.
- Unique creator unlock history is permanent for the advertiser's account, including a snapshot if a creator later deletes their profile. A current package controls whether saved profiles can be viewed; renewal restores old unlocks without consuming the new package's quota, and each package purchase provides a new quota for additional unique profiles. The new package's limit applies immediately, while its purchased days are added after any remaining active time. Expiry is enforced on every profile, image, unlock, and new-conversation request.
- The brand dashboard includes payment/subscription history, saved creator profiles, and in-app notifications. Configure Resend to send payment, activation, 24-hour, 12-hour, 1-hour, and expiration emails. Notification event keys are unique and email delivery is retried idempotently.
- `/admin/subscriptions` is restricted to verified account email addresses in `ADMIN_EMAILS`. Administrators can review advertisers, packages, payments, subscriptions, unlocks, and audit history. They can cancel active subscriptions with a required audit reason; they cannot manually activate an unverified payment.
- `vercel.json` runs `/api/cron/subscription-maintenance` every 15 minutes using `CRON_SECRET`. This supports reminder windows and reconciliation of eSewa transactions with delayed callbacks. Vercel requires a Pro or Enterprise plan for schedules more frequent than once per day; on other hosts, configure an authenticated scheduler to call this endpoint at least every 15 minutes.
- Creators can connect YouTube using read-only Google OAuth from the profile editor without entering a channel link first. After authorization, the app uses a channel returned for the connected Google account to populate the creator's YouTube handle and canonical channel link; verified metrics can then be fetched for that channel. OAuth tokens are encrypted before storage. Engagement across platforms is calculated as average likes divided by average views; it is unavailable when either value is missing or average views are zero. Linking Meta or TikTok accounts and synchronizing their metrics are not implemented yet.
- Creator profile photos (JPG, PNG, or WebP up to 2 MB) are saved with the creator profile. Google account photos are not used as creator profile photos; external object storage is not configured.

## eSewa sandbox and production configuration

1. Apply the Drizzle migrations with `npm run db:migrate` after setting `DATABASE_URL`.
2. In local development or staging, set `ESEWA_ENV=sandbox`, `ESEWA_PRODUCT_CODE=EPAYTEST`, and `ESEWA_SECRET_KEY` to the value documented by eSewa for the sandbox merchant. The official eSewa [ePay documentation](https://developer.esewa.com.np/pages/Epay) and [test credentials page](https://developer.esewa.com.np/pages/Test-credentials) list the supported test wallet accounts and token.
3. Set `APP_URL` to the externally reachable app origin so eSewa can redirect the user to `/api/payments/esewa/callback`. Use `https://` for deployed environments.
4. Configure Resend with `RESEND_API_KEY` and a sender address verified by Resend in `EMAIL_FROM`. Without those settings, in-app notifications still work and email notifications remain queued for retry.
5. Add authorized operators' verified email addresses to `ADMIN_EMAILS` and configure `CRON_SECRET` in the deployment environment. Vercel Cron sends this as a bearer token. Do not expose these values through `NEXT_PUBLIC_*` variables.
6. To switch to production, set `ESEWA_ENV=production` and replace `ESEWA_PRODUCT_CODE` and `ESEWA_SECRET_KEY` with merchant production credentials supplied by eSewa. The integration selects eSewa's production form and transaction-status endpoints from `ESEWA_ENV`; callback verification and the subscription flow remain unchanged. Never use sandbox keys for production.

The official sandbox wallet and merchant credentials are for test transactions only. Keep the merchant secret in environment configuration, do not commit it, and do not use a simulated payment response to grant subscriptions. eSewa payment verification must be completed before profile access is enabled.

Google OAuth requires both app callback URLs (`{BETTER_AUTH_URL}/api/auth/callback/google` and `{BETTER_AUTH_URL}/api/youtube/callback`) in the Google OAuth client configuration. Enable the YouTube Data API v3 and add its read-only scope to the OAuth consent screen. Object-storage environment variables in `.env.example` remain placeholders for future integrations.
