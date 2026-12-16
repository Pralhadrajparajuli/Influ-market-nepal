import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import {
  getEligibleCreatorProfiles,
  getFreeCreatorProfileIds,
  isEligibleCreatorProfile,
} from "@/lib/creator-access";
import {
  canAdvertiserViewCreatorProfile,
  selectFreeCreatorProfileIds,
} from "@/lib/creator-access-rules";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  creatorProfiles,
  socialAccounts,
} from "@/lib/db/schema";
import {
  getActiveSubscriptionForBrand,
  getSubscriptionUnlockedCreatorProfileIds,
} from "@/lib/subscriptions";
import {
  parseSocialMetrics,
  summarizeCreatorMetrics,
} from "@/lib/social-metrics";

function formatSocialPlatform(platform: string) {
  const platformNames: Record<string, string> = {
    youtube: "YouTube",
    facebook: "Facebook",
    instagram: "Instagram",
    tiktok: "TikTok",
  };
  return platformNames[platform.toLowerCase()] ?? platform;
}

function toFullCreator(profile: {
  id: string;
  username: string;
  displayName: string;
  location: string;
  contentCategory: string;
  bio: string;
  contactEmail: string;
  showContactEmail: boolean;
  profileImageData: string | null;
  videoLinks: string[];
}, accounts: Array<{
  platform: string;
  handle: string;
  profileUrl: string;
  metrics: Record<string, string | number | null>;
}>, isUnlocked: boolean, isFreeAccess: boolean) {
  const socialProfiles = accounts.map(({ platform, handle, profileUrl, metrics }) => ({
    platform: formatSocialPlatform(platform),
    handle,
    profileUrl,
    metrics: parseSocialMetrics(metrics),
  }));
  const summary = summarizeCreatorMetrics(socialProfiles);

  return {
    id: profile.id,
    isUnlocked,
    hasAccess: true,
    isFreeAccess,
    username: profile.username,
    displayName: profile.displayName,
    location: profile.location,
    contentCategory: profile.contentCategory,
    bio: profile.bio,
    contactEmail: profile.showContactEmail ? profile.contactEmail : "",
    showContactEmail: profile.showContactEmail,
    profilePicture: profile.profileImageData
      ? `/api/creators/${encodeURIComponent(profile.username)}/image`
      : "",
    videoLinks: profile.videoLinks,
    socialAccounts: socialProfiles,
    totalFollowers: summary.totalFollowers,
    averageViewsPerPost: summary.averageViewsPerPost,
    averageLikesPerPost: summary.averageLikesPerPost,
    engagementRate: summary.engagementRate,
  };
}

export async function GET(request: Request) {
  const username = new URL(request.url).searchParams.get("username")?.trim().toLowerCase();
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in as a hiring team to view creator profiles." }, { status: 401 });
  }

  const db = getDatabase();
  if (username) {
    if (session.user.role !== "USER" || !["ADVERTISER", "INFLUENCER"].includes(session.user.accountType)) {
      return NextResponse.json({ error: "This account cannot view creator profiles." }, { status: 403 });
    }

    const [profile] = await db
      .select({
        id: creatorProfiles.id,
        userId: creatorProfiles.userId,
        isPublic: creatorProfiles.isPublic,
        username: creatorProfiles.username,
        displayName: creatorProfiles.displayName,
        location: creatorProfiles.location,
        contentCategory: creatorProfiles.contentCategory,
        bio: creatorProfiles.bio,
        contactEmail: creatorProfiles.contactEmail,
        showContactEmail: creatorProfiles.showContactEmail,
        profileImageData: creatorProfiles.profileImageData,
        videoLinks: creatorProfiles.videoLinks,
      })
      .from(creatorProfiles)
      .where(sql`lower(${creatorProfiles.username}) = ${username}`)
      .limit(1);

    if (!profile) return NextResponse.json({ creators: [], hasPackage: false });

    const isOwner = session.user.accountType === "INFLUENCER" && profile.userId === session.user.id;
    if (!profile.isPublic && !isOwner) {
      return NextResponse.json({ error: "Creator profile not found." }, { status: 404 });
    }
    if (!isOwner && !(await isEligibleCreatorProfile(profile.id))) {
      return NextResponse.json({ error: "Creator profile not found." }, { status: 404 });
    }

    let hasPackage = false;
    let canView = isOwner;
    let isUnlocked = false;
    let isFreeAccess = false;
    if (session.user.accountType === "ADVERTISER") {
      const [brandProfile] = await db
        .select({ id: brandProfiles.id })
        .from(brandProfiles)
        .where(eq(brandProfiles.userId, session.user.id))
        .limit(1);
      if (!brandProfile) {
        return NextResponse.json({ error: "Complete your hiring profile to view creators." }, { status: 409 });
      }

      const activeSubscription = await getActiveSubscriptionForBrand(brandProfile.id);
      hasPackage = Boolean(activeSubscription);
      isFreeAccess = (await getFreeCreatorProfileIds()).has(profile.id);
      canView = isFreeAccess;
      if (activeSubscription) {
        isUnlocked = await getSubscriptionUnlockedCreatorProfileIds(activeSubscription.id)
          .then((creatorProfileIds) => creatorProfileIds.has(profile.id));
      }
      canView = canAdvertiserViewCreatorProfile({
        hasFreeAccess: isFreeAccess,
        hasActiveSubscription: Boolean(activeSubscription),
        hasCurrentSubscriptionUnlock: isUnlocked,
      });
    }

    if (!canView) {
      return NextResponse.json(
        { creators: [], hasPackage, locked: true },
        { status: 402, headers: { "Cache-Control": "no-store" } },
      );
    }

    const accounts = await db
      .select({
        platform: socialAccounts.platform,
        handle: socialAccounts.handle,
        profileUrl: socialAccounts.profileUrl,
        metrics: socialAccounts.metrics,
      })
      .from(socialAccounts)
      .where(and(
        eq(socialAccounts.creatorProfileId, profile.id),
        eq(socialAccounts.isVisible, true),
      ));

    return NextResponse.json({
      creators: [toFullCreator(profile, accounts, isUnlocked, isFreeAccess)],
      hasPackage,
    }, { headers: { "Cache-Control": "no-store" } });
  }

  if (session.user.role !== "USER" || session.user.accountType !== "ADVERTISER") {
    return NextResponse.json({ error: "Only hiring team accounts can browse creator profiles." }, { status: 403 });
  }

  const [brandProfile] = await db
    .select({ id: brandProfiles.id })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);
  if (!brandProfile) {
    return NextResponse.json({ error: "Complete your hiring profile to browse creators." }, { status: 409 });
  }

  const activeSubscription = await getActiveSubscriptionForBrand(brandProfile.id);
  const [profiles, activeUnlockIds] = await Promise.all([
    getEligibleCreatorProfiles(),
    activeSubscription
      ? getSubscriptionUnlockedCreatorProfileIds(activeSubscription.id)
      : Promise.resolve(new Set<string>()),
  ]);
  const freeCreatorIds = selectFreeCreatorProfileIds(profiles, new Date());

  const creators = profiles.map((profile) => {
    const socialProfiles = profile.accounts;
    const isUnlocked = activeUnlockIds.has(profile.id);
    const isFreeAccess = freeCreatorIds.has(profile.id);
    const hasAccess = canAdvertiserViewCreatorProfile({
      hasFreeAccess: isFreeAccess,
      hasActiveSubscription: Boolean(activeSubscription),
      hasCurrentSubscriptionUnlock: isUnlocked,
    });
    if (hasAccess) {
      return toFullCreator(
        profile,
        socialProfiles.map(({ platform, handle, profileUrl, metrics }) => ({
          platform,
          handle,
          profileUrl,
          metrics,
        })),
        isUnlocked,
        isFreeAccess,
      );
    }

    return {
      id: profile.id,
      isUnlocked,
      hasAccess: false,
      isFreeAccess: false,
    };
  });

  return NextResponse.json({
    creators,
    hasPackage: Boolean(activeSubscription),
    activeSubscription: activeSubscription
      ? {
          packageId: activeSubscription.packageId,
          packageName: activeSubscription.packageName,
          expiresAt: activeSubscription.expiresAt,
          profileLimit: activeSubscription.profileLimit,
          unlockedProfileCount: activeSubscription.unlockedProfileCount,
        }
      : null,
  }, { headers: { "Cache-Control": "no-store" } });
}
