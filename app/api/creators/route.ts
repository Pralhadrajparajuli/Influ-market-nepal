import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  creatorProfiles,
  socialAccounts,
  unlockedCreatorProfiles,
} from "@/lib/db/schema";
import { getActiveSubscriptionForBrand } from "@/lib/subscriptions";
import { parseSocialMetrics, summarizeCreatorMetrics } from "@/lib/social-metrics";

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
}>) {
  const socialProfiles = accounts.map(({ platform, handle, profileUrl, metrics }) => ({
    platform: formatSocialPlatform(platform),
    handle,
    profileUrl,
    metrics: parseSocialMetrics(metrics),
  }));
  const summary = summarizeCreatorMetrics(socialProfiles);

  return {
    id: profile.id,
    isUnlocked: true,
    hasAccess: true,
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
    if (session.user.role !== "brand" && session.user.role !== "influencer") {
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

    const isOwner = session.user.role === "influencer" && profile.userId === session.user.id;
    if (!profile.isPublic && !isOwner) {
      return NextResponse.json({ error: "Creator profile not found." }, { status: 404 });
    }

    let hasPackage = false;
    let canView = isOwner;
    if (session.user.role === "brand") {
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
      if (activeSubscription) {
        const [unlock] = await db
          .select({ id: unlockedCreatorProfiles.id })
          .from(unlockedCreatorProfiles)
          .where(and(
            eq(unlockedCreatorProfiles.brandProfileId, brandProfile.id),
            eq(unlockedCreatorProfiles.creatorProfileId, profile.id),
          ))
          .limit(1);
        canView = Boolean(unlock);
      }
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
      creators: [toFullCreator(profile, accounts)],
      hasPackage,
    }, { headers: { "Cache-Control": "no-store" } });
  }

  if (session.user.role !== "brand") {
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
  const [profiles, unlocks] = await Promise.all([
    db
      .select({
        id: creatorProfiles.id,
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
      .where(eq(creatorProfiles.isPublic, true))
      .orderBy(desc(creatorProfiles.createdAt)),
    db
      .select({ creatorProfileId: unlockedCreatorProfiles.creatorProfileId })
      .from(unlockedCreatorProfiles)
      .where(eq(unlockedCreatorProfiles.brandProfileId, brandProfile.id)),
  ]);
  const unlockedIds = new Set(unlocks.map((unlock) => unlock.creatorProfileId));
  const accounts = profiles.length
    ? await db
        .select({
          creatorProfileId: socialAccounts.creatorProfileId,
          platform: socialAccounts.platform,
          handle: socialAccounts.handle,
          profileUrl: socialAccounts.profileUrl,
          metrics: socialAccounts.metrics,
        })
        .from(socialAccounts)
        .where(and(
          inArray(socialAccounts.creatorProfileId, profiles.map((profile) => profile.id)),
          eq(socialAccounts.isVisible, true),
        ))
    : [];

  const creators = profiles.map((profile) => {
    const socialProfiles = accounts.filter((account) => account.creatorProfileId === profile.id);
    const summary = summarizeCreatorMetrics(socialProfiles.map((account) => ({
      platform: formatSocialPlatform(account.platform),
      handle: "",
      profileUrl: "",
      metrics: parseSocialMetrics(account.metrics),
    })));
    const isUnlocked = unlockedIds.has(profile.id);
    const hasAccess = Boolean(activeSubscription && isUnlocked);
    if (hasAccess) {
      return toFullCreator(
        profile,
        socialProfiles.map(({ platform, handle, profileUrl, metrics }) => ({
          platform,
          handle,
          profileUrl,
          metrics,
        })),
      );
    }

    return {
      id: profile.id,
      isUnlocked,
      hasAccess: false,
      contentCategory: profile.contentCategory,
      totalFollowers: summary.totalFollowers,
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
