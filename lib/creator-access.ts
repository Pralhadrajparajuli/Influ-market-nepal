import {
  and,
  asc,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  sql,
} from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import {
  creatorProfiles,
  socialAccounts,
  user,
} from "@/lib/db/schema";
import { selectFreeCreatorProfileIds } from "./creator-access-rules";
import { summarizeCreatorMetrics } from "./social-metrics";

function eligibleCreatorCondition(db: ReturnType<typeof getDatabase>, creatorProfileId?: string) {
  return and(
    creatorProfileId ? eq(creatorProfiles.id, creatorProfileId) : undefined,
    eq(user.role, "USER"),
    eq(user.accountType, "INFLUENCER"),
    eq(user.status, "active"),
    eq(creatorProfiles.isPublic, true),
    eq(creatorProfiles.termsAccepted, true),
    isNotNull(creatorProfiles.profileImageData),
    sql`length(btrim(${creatorProfiles.username})) > 0`,
    sql`length(btrim(${creatorProfiles.displayName})) > 0`,
    sql`length(btrim(${creatorProfiles.location})) > 0`,
    sql`length(btrim(${creatorProfiles.contentCategory})) > 0`,
    sql`length(btrim(${creatorProfiles.bio})) > 0`,
    sql`length(btrim(${creatorProfiles.contactEmail})) > 0`,
    exists(
      db
        .select({ id: socialAccounts.id })
        .from(socialAccounts)
        .where(and(
          eq(socialAccounts.creatorProfileId, creatorProfiles.id),
          eq(socialAccounts.isVisible, true),
          sql`length(btrim(${socialAccounts.profileUrl})) > 0`,
        )),
    ),
  );
}

export async function getEligibleCreatorProfiles() {
  const db = getDatabase();
  const profiles = await db
    .select({
      id: creatorProfiles.id,
      userId: creatorProfiles.userId,
      username: creatorProfiles.username,
      displayName: creatorProfiles.displayName,
      location: creatorProfiles.location,
      contentCategory: creatorProfiles.contentCategory,
      bio: creatorProfiles.bio,
      contactEmail: creatorProfiles.contactEmail,
      showContactEmail: creatorProfiles.showContactEmail,
      profileImageData: creatorProfiles.profileImageData,
      videoLinks: creatorProfiles.videoLinks,
      updatedAt: creatorProfiles.updatedAt,
    })
    .from(creatorProfiles)
    .innerJoin(user, eq(user.id, creatorProfiles.userId))
    .where(eligibleCreatorCondition(db))
    .orderBy(desc(creatorProfiles.updatedAt), asc(creatorProfiles.id));

  if (profiles.length === 0) return [];

  const accounts = await db
    .select({
      creatorProfileId: socialAccounts.creatorProfileId,
      platform: socialAccounts.platform,
      handle: socialAccounts.handle,
      profileUrl: socialAccounts.profileUrl,
      metrics: socialAccounts.metrics,
      updatedAt: socialAccounts.updatedAt,
      lastSyncedAt: socialAccounts.lastSyncedAt,
    })
    .from(socialAccounts)
    .where(and(
      inArray(socialAccounts.creatorProfileId, profiles.map((profile) => profile.id)),
      eq(socialAccounts.isVisible, true),
    ));
  const accountsByCreator = new Map<string, typeof accounts>();
  for (const account of accounts) {
    const creatorAccounts = accountsByCreator.get(account.creatorProfileId) ?? [];
    creatorAccounts.push(account);
    accountsByCreator.set(account.creatorProfileId, creatorAccounts);
  }

  return profiles.map((profile) => {
    const profileAccounts = accountsByCreator.get(profile.id) ?? [];
    const accountActivityTimes = profileAccounts.flatMap((account) =>
      [account.updatedAt, account.lastSyncedAt].filter((date): date is Date => date !== null),
    );
    const lastActivityAt = [profile.updatedAt, ...accountActivityTimes]
      .reduce<Date | null>((latest, date) => latest === null || date > latest ? date : latest, null);
    const metrics = summarizeCreatorMetrics(profileAccounts);

    return {
      ...profile,
      isPublic: true,
      isActive: true,
      isComplete: true,
      accounts: profileAccounts,
      lastActivityAt,
      engagementRate: metrics.engagementRate,
    };
  });
}

export async function isEligibleCreatorProfile(creatorProfileId: string) {
  const db = getDatabase();
  const [profile] = await db
    .select({ id: creatorProfiles.id })
    .from(creatorProfiles)
    .innerJoin(user, eq(user.id, creatorProfiles.userId))
    .where(eligibleCreatorCondition(db, creatorProfileId))
    .limit(1);

  return Boolean(profile);
}

export async function getFreeCreatorProfileIds(now = new Date()) {
  const profiles = await getEligibleCreatorProfiles();
  return selectFreeCreatorProfileIds(profiles, now);
}
