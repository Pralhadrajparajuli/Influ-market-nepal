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
   - `ESEWA_ENV=sandbox`, `ESEWA_PRODUCT_CODE=EPAYTEST`, and `ESEWA_SECRET_KEY` from eSewa's official sandbox documentation to enable eSewa checkout.
   - `KHALTI_ENV=sandbox` and `KHALTI_SECRET_KEY` from Khalti's merchant sandbox dashboard to enable Khalti checkout.
   - `RESEND_API_KEY` and a verified `EMAIL_FROM` address to deliver notification emails.
   - `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, and optionally `INITIAL_ADMIN_NAME` for the one-time administrator seed command, and `CRON_SECRET` as a strong random secret.
3. Install dependencies with `npm install`.
4. Apply the schema with `npm run db:migrate`.
5. Start the app with `npm run dev`.

The development server uses port `3000` and exits with an error if that port is already occupied instead of silently switching to another port.

Keep actual credentials in `.env.local`; never add them to source control or paste them into chat. `npm run db:generate` creates a migration when the Drizzle schema changes. The command needs a `DATABASE_URL` environment variable, but generation does not connect to the database.

## Backend status

- Email/password sign-up and sign-in use Better Auth.
- Google OAuth sign-up and sign-in use the configured `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET`.
- RBAC reuses the existing Better Auth `user` table: `role` is `USER` or `ADMIN`, while `accountType` is `INFLUENCER` or `ADVERTISER`. Migration 0009 maps existing influencer/brand users without changing their IDs, credentials, OAuth links, profiles, or subscription history. Public registration always creates a `USER`; role and account type cannot be changed through user-update APIs.
- To provision the first administrator without public sign-up, set `INITIAL_ADMIN_EMAIL`, `INITIAL_ADMIN_PASSWORD`, and optionally `INITIAL_ADMIN_NAME`, then run `npm run db:seed-admin` against the intended database. The script creates a verified admin account with a Better Auth-hashed password. It can also promote an existing verified account; it refuses to take over an existing unverified account.
- `/admin` and all `/api/admin/*` endpoints require an authenticated active `ADMIN` account. The dedicated email/password sign-in page is `/login/admin`; it does not provision administrator accounts. The dashboard manages regular account status, registration availability, subscription package price, duration, profile limits and availability, notification email retries, platform analytics, and audited changes. Package edits apply to future checkouts; payment and subscription records retain their purchase-time values. Creators manage their own profile details. Payment and subscription investigation is available at `/admin/subscriptions`; payment status cannot be manually set to successful.
- User accounts, accepted account terms, creator and brand profile details, social links and their public visibility settings, profile photos, and featured video links are saved to Neon through authenticated APIs. Creators can hide or restore a social account from the influencer dashboard without disconnecting it. Browser storage is used only to recover an unsaved legacy creator draft; saved profiles are loaded from the database.
- Influencer email and Google sign-up create an account and open the creator dashboard. Creators then use the dashboard to create a public profile with their contact details, bio, category, social profiles, and profile photo.
- Creators can keep their profile private from hiring-team discovery and make it public later from the influencer dashboard. Private profiles are hidden from discovery, direct public pages, profile images, and new conversation requests.
- Creators use `/influencer/dashboard` to manage their own profile and messages; hiring accounts use `/brand/dashboard` for creator discovery and their separate inbox.
- Influencers and hiring teams can permanently delete their own accounts from their dashboards; associated profile, social, conversation, and message records are removed by database cascades.
- Creator conversations and messages are persisted in Neon. Conversation and message APIs verify account ownership before allowing access.
- Brand subscriptions use the Basic (NPR 10, 2 days, 2 additional unlocks), Premium (NPR 20, 3 days, 4 additional unlocks), and Business (NPR 30, 6 days, 6 additional unlocks) packages by default. Premium is marked Most Popular. Administrators can edit price, duration, profile limits, and availability in Admin; package cards use the server API as their source of truth, and the server does not trust submitted prices or limits.
- Two eligible public creator profiles receive free access each UTC day. The daily selection is shared by all free advertisers, rotates through eligible profiles, and ranks recent activity and engagement; only active, complete, publicly visible influencer accounts are eligible. Other eligible profiles appear as locked cards without profile metadata and link to package options. Paid packages add their configured number of explicit unlocks. Profile, image, unlock, and new-conversation requests enforce eligibility and active subscription expiry on the server; existing conversations and messages remain participant-authorized independently of subscriptions.
- eSewa checkout uses the official ePay v2 sandbox/production endpoints, and Khalti checkout uses the official ePayment v2 (`epayment/initiate/` and `epayment/lookup/`) sandbox/production endpoints. A package activates only after the backend confirms the matching transaction status and amount directly with eSewa's status API or Khalti's lookup API. Pending, failed, cancelled, and unverified payments never grant access. Merchant secret keys and checkout signatures stay on the server.
- Creator unlock records are retained internally for account and administrative history, but paid profiles are not shown as saved profiles and are inaccessible after their package expires unless they are currently in free access or unlocked again with a current package. Only profiles unlocked under the current unexpired package (or currently included in free access) are viewable. Each package purchase grants its own profile quota, and purchased days are added after any remaining active time. Subscription expiry never deletes or restricts existing conversations or messages.
- The brand dashboard separates Billing & History from Notifications. Notifications include verified and failed payments, subscription reminders and expiration, and new conversation messages. Configure Resend for payment, activation, expiry reminders, expiration, and message emails. Notification event keys are unique and email delivery is retried idempotently.
- `vercel.json` schedules `/api/cron/subscription-maintenance` once per day (`0 0 * * *`) using `CRON_SECRET` so deployments succeed on Vercel Hobby plans (Vercel restricts sub-daily cron schedules to Pro or Enterprise). Active package expiration is still enforced live in database queries; for 15-minute eSewa/Khalti reconciliation and expiry reminder delivery without upgrading Vercel, trigger `/api/cron/subscription-maintenance` from an external scheduler with `Authorization: Bearer <CRON_SECRET>`.
- Creators can connect YouTube using read-only Google OAuth from the profile editor without entering a channel link first. After authorization, the app uses a channel returned for the connected Google account to populate the creator's YouTube handle and canonical channel link; verified metrics can then be fetched for that channel. OAuth tokens are encrypted before storage. Engagement across platforms is calculated as average likes divided by average views; it is unavailable when either value is missing or average views are zero. Linking Meta or TikTok accounts and synchronizing their metrics are not implemented yet.
- Creator profile photos (JPG, PNG, or WebP up to 2 MB) are saved with the creator profile. Google account photos are not used as creator profile photos; external object storage is not configured.

## Administrator provisioning

1. Apply migrations with `npm run db:migrate`; migration 0009 preserves existing user IDs while moving legacy creator/brand values into the `accountType` column. Migration 0010 initializes package availability controls, and migration 0011 adds editable package values and purchase-time billing snapshots.
2. Set `INITIAL_ADMIN_EMAIL` and a strong `INITIAL_ADMIN_PASSWORD` in private environment configuration; optionally set `INITIAL_ADMIN_NAME`. No website sign-up or email verification is needed for a newly created admin account.
3. Run `npm run db:seed-admin` against the intended database. The script creates a standalone admin account and stores the password using Better Auth's password hashing. If the email already belongs to a verified account, that account is promoted instead (and if `INITIAL_ADMIN_PASSWORD` is set, adds or syncs its email/password credential); an existing unverified account is not taken over.
4. Sign in at `/login/admin` with the administrator email and password. Remove all `INITIAL_ADMIN_*` values from the runtime environment after provisioning.

## eSewa & Khalti sandbox and production configuration

1. Apply the Drizzle migrations with `npm run db:migrate` after setting `DATABASE_URL`.
2. For eSewa in local development or staging, set `ESEWA_ENV=sandbox`, `ESEWA_PRODUCT_CODE=EPAYTEST`, and `ESEWA_SECRET_KEY` to the value documented by eSewa for the sandbox merchant. The official eSewa [ePay documentation](https://developer.esewa.com.np/pages/Epay) and [test credentials page](https://developer.esewa.com.np/pages/Test-credentials) list the supported test wallet accounts and token.
3. For Khalti in local development or staging, set `KHALTI_ENV=sandbox` and `KHALTI_SECRET_KEY` to your live-test merchant secret key from Khalti (`dev.khalti.com`). Official Khalti sandbox test accounts (`9800000000`–`9800000005`, MPIN `1111`, OTP `987654`) work on `test-pay.khalti.com`.
4. Set `APP_URL` to the externally reachable app origin so eSewa can redirect to `/api/payments/esewa/callback` and Khalti can redirect to `/api/payments/khalti/callback`. Use `https://` for deployed environments.
5. Configure Resend with `RESEND_API_KEY` and a sender address verified by Resend in `EMAIL_FROM`. Without those settings, in-app notifications still work and email notifications remain queued for retry.
6. Configure `CRON_SECRET` in the deployment environment. Vercel Cron sends this as a bearer token. Do not expose this value through `NEXT_PUBLIC_*` variables.
7. To switch to production, set `ESEWA_ENV=production` / `KHALTI_ENV=production` and replace the sandbox secret keys and product codes with merchant production credentials. Never use sandbox keys for production.

The official sandbox wallet and merchant credentials are for test transactions only. Keep merchant secrets in environment configuration, do not commit them, and do not use a simulated payment response to grant subscriptions. Payment verification with eSewa or Khalti must be completed before profile access is enabled.

Google OAuth requires both app callback URLs (`{BETTER_AUTH_URL}/api/auth/callback/google` and `{BETTER_AUTH_URL}/api/youtube/callback`) in the Google OAuth client configuration. Enable the YouTube Data API v3 and add its read-only scope to the OAuth consent screen. Object-storage environment variables in `.env.example` remain placeholders for future integrations.
