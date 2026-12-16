import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const timestampColumn = (name: string) =>
  timestamp(name, { withTimezone: true, mode: "date" });

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("emailVerified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("influencer"),
  termsAccepted: boolean("termsAccepted").notNull().default(false),
  createdAt: timestampColumn("createdAt").notNull().defaultNow(),
  updatedAt: timestampColumn("updatedAt").notNull().defaultNow(),
});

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
};
