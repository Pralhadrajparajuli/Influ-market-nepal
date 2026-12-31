import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  integer,
} from "drizzle-orm/pg-core";

const timestampColumn = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("USER"),
  accountType: text("accountType").notNull().default("INFLUENCER"),
  status: text("status").notNull().default("active"),
  termsAccepted: boolean("termsAccepted").notNull().default(false),
  createdAt: timestampColumn("createdAt").notNull().defaultNow(),
  updatedAt: timestampColumn("updatedAt").notNull().defaultNow(),
}, (table) => [
  check("user_role_check", sql`${table.role} IN ('ADMIN', 'USER')`),
  check("user_account_type_check", sql`${table.accountType} IN ('INFLUENCER', 'ADVERTISER')`),
  check("user_status_check", sql`${table.status} IN ('active', 'suspended')`),
]);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestampColumn("expiresAt").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestampColumn("createdAt").notNull().defaultNow(),
    updatedAt: timestampColumn("updatedAt").notNull().defaultNow(),
    ipAddress: text("ipAddress"),
    userAgent: text("userAgent"),
    userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("accountId").notNull(),
    providerId: text("providerId").notNull(),
    userId: text("userId").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("accessToken"),
    refreshToken: text("refreshToken"),
    idToken: text("idToken"),
    accessTokenExpiresAt: timestampColumn("accessTokenExpiresAt"),
    refreshTokenExpiresAt: timestampColumn("refreshTokenExpiresAt"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestampColumn("createdAt").notNull().defaultNow(),
    updatedAt: timestampColumn("updatedAt").notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestampColumn("expiresAt").notNull(),
    createdAt: timestampColumn("createdAt").notNull().defaultNow(),
    updatedAt: timestampColumn("updatedAt").notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const creatorProfiles = pgTable(
  "creator_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull().unique().references(() => user.id, { onDelete: "cascade" }),
    username: text("username").notNull().unique(),
    displayName: text("display_name").notNull(),
    location: text("location").notNull(),
    contentCategory: text("content_category").notNull(),
    bio: text("bio").notNull().default(""),
    contactEmail: text("contact_email").notNull(),
    showContactEmail: boolean("show_contact_email").notNull().default(false),
    profileImageKey: text("profile_image_key"),
    profileImageData: text("profile_image_data"),
    videoLinks: jsonb("video_links").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    termsAccepted: boolean("terms_accepted").notNull().default(false),
    isPublic: boolean("is_public").notNull().default(true),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("creator_profiles_username_lower_idx").on(sql`lower(${table.username})`)],
);

export const brandProfiles = pgTable("brand_profiles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: text("user_id").notNull().unique().references(() => user.id, { onDelete: "cascade" }),
  companyName: text("company_name").notNull(),
  industry: text("industry").notNull(),
  location: text("location").notNull(),
  website: text("website"),
  creatorAccessEnabled: boolean("creator_access_enabled").notNull().default(false),
  createdAt: timestampColumn("created_at").notNull().defaultNow(),
  updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
});

export const billingPayments = pgTable(
  "billing_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandProfileId: uuid("brand_profile_id").notNull().references(() => brandProfiles.id, { onDelete: "cascade" }),
    packageId: text("package_id").notNull(),
    packageName: text("package_name").notNull(),
    amount: integer("amount").notNull(),
    durationDays: integer("duration_days").notNull(),
    profileLimit: integer("profile_limit").notNull(),
    currency: text("currency").notNull().default("NPR"),
    paymentMethod: text("payment_method").notNull().default("esewa"),
    productCode: text("product_code").notNull(),
    transactionUuid: text("transaction_uuid").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status").notNull().default("pending"),
    esewaReferenceId: text("esewa_reference_id"),
    gatewayPidx: text("gateway_pidx"),
    gatewayPaymentUrl: text("gateway_payment_url"),
    gatewayTransactionId: text("gateway_transaction_id"),
    gatewayStatus: text("gateway_status"),
    verifiedAt: timestampColumn("verified_at"),
    failureReason: text("failure_reason"),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("billing_payments_package_snapshot_positive", sql`${table.amount} > 0 AND ${table.durationDays} > 0 AND ${table.profileLimit} > 0`),
    check("billing_payments_payment_method_check", sql`${table.paymentMethod} IN ('esewa', 'khalti')`),
    uniqueIndex("billing_payments_transaction_uuid_idx").on(table.transactionUuid),
    uniqueIndex("billing_payments_gateway_pidx_idx")
      .on(table.gatewayPidx)
      .where(sql`${table.gatewayPidx} IS NOT NULL`),
    uniqueIndex("billing_payments_brand_idempotency_idx").on(table.brandProfileId, table.idempotencyKey),
    uniqueIndex("billing_payments_one_pending_per_brand_idx")
      .on(table.brandProfileId)
      .where(sql`${table.status} IN ('pending', 'unverified')`),
    index("billing_payments_brand_created_idx").on(table.brandProfileId, table.createdAt),
    index("billing_payments_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const brandSubscriptions = pgTable(
  "brand_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandProfileId: uuid("brand_profile_id").notNull().references(() => brandProfiles.id, { onDelete: "cascade" }),
    paymentId: uuid("payment_id").notNull().unique().references(() => billingPayments.id, { onDelete: "cascade" }),
    packageId: text("package_id").notNull(),
    packageName: text("package_name").notNull(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("NPR"),
    paymentMethod: text("payment_method").notNull().default("esewa"),
    transactionUuid: text("transaction_uuid").notNull().unique(),
    durationDays: integer("duration_days").notNull(),
    startsAt: timestampColumn("starts_at").notNull(),
    expiresAt: timestampColumn("expires_at").notNull(),
    profileLimit: integer("profile_limit").notNull(),
    unlockedProfileCount: integer("unlocked_profile_count").notNull().default(0),
    status: text("status").notNull().default("active"),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("brand_subscriptions_duration_days_positive", sql`${table.durationDays} > 0`),
    check("brand_subscriptions_payment_method_check", sql`${table.paymentMethod} IN ('esewa', 'khalti')`),
    index("brand_subscriptions_brand_status_idx").on(table.brandProfileId, table.status),
    index("brand_subscriptions_expires_at_idx").on(table.expiresAt),
    uniqueIndex("brand_subscriptions_one_active_per_brand_idx")
      .on(table.brandProfileId)
      .where(sql`${table.status} = 'active'`),
  ],
);

export const unlockedCreatorProfiles = pgTable(
  "unlocked_creator_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandProfileId: uuid("brand_profile_id").notNull().references(() => brandProfiles.id, { onDelete: "cascade" }),
    creatorProfileId: uuid("creator_profile_id").notNull(),
    creatorUsername: text("creator_username").notNull(),
    creatorName: text("creator_name").notNull(),
    unlockedAt: timestampColumn("unlocked_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("unlocked_creator_profiles_brand_creator_idx").on(table.brandProfileId, table.creatorProfileId),
    index("unlocked_creator_profiles_brand_idx").on(table.brandProfileId),
  ],
);

export const subscriptionProfileUnlocks = pgTable(
  "subscription_profile_unlocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subscriptionId: uuid("subscription_id").notNull().references(() => brandSubscriptions.id, { onDelete: "cascade" }),
    creatorProfileId: uuid("creator_profile_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" }),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("subscription_profile_unlocks_subscription_creator_idx").on(table.subscriptionId, table.creatorProfileId),
    index("subscription_profile_unlocks_subscription_idx").on(table.subscriptionId),
  ],
);

export const userNotifications = pgTable(
  "user_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    eventKey: text("event_key").notNull(),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    readAt: timestampColumn("read_at"),
    emailStatus: text("email_status").notNull().default("pending"),
    emailClaimedAt: timestampColumn("email_claimed_at"),
    emailSentAt: timestampColumn("email_sent_at"),
    emailAttempts: integer("email_attempts").notNull().default(0),
    emailLastError: text("email_last_error"),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_notifications_user_event_idx").on(table.userId, table.eventKey),
    index("user_notifications_user_created_idx").on(table.userId, table.createdAt),
    index("user_notifications_email_status_idx").on(table.emailStatus, table.createdAt),
  ],
);

export const subscriptionAdminAuditLogs = pgTable(
  "subscription_admin_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: text("actor_user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    brandProfileId: uuid("brand_profile_id").notNull().references(() => brandProfiles.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => brandSubscriptions.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    reason: text("reason").notNull(),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("subscription_admin_audit_logs_brand_created_idx").on(table.brandProfileId, table.createdAt),
    index("subscription_admin_audit_logs_subscription_idx").on(table.subscriptionId),
  ],
);

export const adminActivityLogs = pgTable(
  "admin_activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: text("actor_user_id").references(() => user.id, { onDelete: "set null" }),
    actorEmail: text("actor_email").notNull(),
    targetUserId: text("target_user_id").references(() => user.id, { onDelete: "set null" }),
    targetUserEmail: text("target_user_email"),
    action: text("action").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().notNull().default(sql`'{}'::jsonb`),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("admin_activity_logs_actor_created_idx").on(table.actorUserId, table.createdAt),
    index("admin_activity_logs_target_created_idx").on(table.targetUserId, table.createdAt),
  ],
);

export const platformSettings = pgTable(
  "platform_settings",
  {
    key: text("key").primaryKey(),
    value: jsonb("value").$type<boolean | string | number>().notNull(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [index("platform_settings_updated_idx").on(table.updatedAt)],
);

export const subscriptionPackageSettings = pgTable(
  "subscription_package_settings",
  {
    packageId: text("package_id").primaryKey(),
    enabled: boolean("enabled").notNull().default(true),
    amount: integer("amount").notNull(),
    durationDays: integer("duration_days").notNull(),
    profileLimit: integer("profile_limit").notNull(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check("subscription_package_settings_values_positive", sql`${table.amount} > 0 AND ${table.durationDays} > 0 AND ${table.profileLimit} > 0`),
    index("subscription_package_settings_updated_idx").on(table.updatedAt),
  ],
);

export const socialConnections = pgTable(
  "social_connections",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    creatorProfileId: uuid("creator_profile_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    externalAccountId: text("external_account_id").notNull(),
    accessTokenEncrypted: text("access_token_encrypted").notNull(),
    refreshTokenEncrypted: text("refresh_token_encrypted"),
    accessTokenExpiresAt: timestampColumn("access_token_expires_at"),
    refreshTokenExpiresAt: timestampColumn("refresh_token_expires_at"),
    scopes: text("scopes").array().notNull().default(sql`ARRAY[]::text[]`),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("social_connections_creator_provider_idx").on(table.creatorProfileId, table.provider),
    index("social_connections_provider_account_idx").on(table.provider, table.externalAccountId),
  ],
);

export const socialAccounts = pgTable(
  "social_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    creatorProfileId: uuid("creator_profile_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" }),
    connectionId: uuid("connection_id").references(() => socialConnections.id, { onDelete: "set null" }),
    platform: text("platform").notNull(),
    externalAccountId: text("external_account_id"),
    handle: text("handle").notNull().default(""),
    displayName: text("display_name"),
    profileUrl: text("profile_url").notNull().default(""),
    isVisible: boolean("is_visible").notNull().default(true),
    avatarUrl: text("avatar_url"),
    metrics: jsonb("metrics").$type<Record<string, string | number | null>>().notNull().default(sql`'{}'::jsonb`),
    lastSyncedAt: timestampColumn("last_synced_at"),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("social_accounts_creator_platform_idx").on(table.creatorProfileId, table.platform),
    index("social_accounts_connection_id_idx").on(table.connectionId),
  ],
);

export const oauthStates = pgTable(
  "oauth_states",
  {
    stateHash: text("state_hash").primaryKey(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    codeVerifier: text("code_verifier"),
    expiresAt: timestampColumn("expires_at").notNull(),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
  },
  (table) => [index("oauth_states_expires_at_idx").on(table.expiresAt)],
);

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    creatorProfileId: uuid("creator_profile_id").notNull().references(() => creatorProfiles.id, { onDelete: "cascade" }),
    brandProfileId: uuid("brand_profile_id").notNull().references(() => brandProfiles.id, { onDelete: "cascade" }),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
    updatedAt: timestampColumn("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("conversations_creator_brand_idx").on(table.creatorProfileId, table.brandProfileId),
    index("conversations_brand_updated_idx").on(table.brandProfileId, table.updatedAt),
    index("conversations_creator_updated_idx").on(table.creatorProfileId, table.updatedAt),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
    senderUserId: text("sender_user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestampColumn("created_at").notNull().defaultNow(),
  },
  (table) => [index("messages_conversation_created_idx").on(table.conversationId, table.createdAt)],
);

export const creatorProfilesRelations = relations(creatorProfiles, ({ many }) => ({
  socialConnections: many(socialConnections),
  socialAccounts: many(socialAccounts),
  conversations: many(conversations),
}));

export const socialConnectionsRelations = relations(socialConnections, ({ one, many }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [socialConnections.creatorProfileId],
    references: [creatorProfiles.id],
  }),
  accounts: many(socialAccounts),
}));

export const socialAccountsRelations = relations(socialAccounts, ({ one }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [socialAccounts.creatorProfileId],
    references: [creatorProfiles.id],
  }),
  connection: one(socialConnections, {
    fields: [socialAccounts.connectionId],
    references: [socialConnections.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  creatorProfile: one(creatorProfiles, {
    fields: [conversations.creatorProfileId],
    references: [creatorProfiles.id],
  }),
  brandProfile: one(brandProfiles, {
    fields: [conversations.brandProfileId],
    references: [brandProfiles.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  sender: one(user, {
    fields: [messages.senderUserId],
    references: [user.id],
  }),
}));

export const authSchema = { user, session, account, verification };
export const schema = {
  ...authSchema,
  creatorProfiles,
  brandProfiles,
  socialConnections,
  socialAccounts,
  oauthStates,
  conversations,
  messages,
  billingPayments,
  brandSubscriptions,
  unlockedCreatorProfiles,
  subscriptionProfileUnlocks,
  userNotifications,
  subscriptionAdminAuditLogs,
  adminActivityLogs,
  platformSettings,
  subscriptionPackageSettings,
};
