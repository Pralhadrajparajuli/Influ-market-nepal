import type { Metadata } from "next";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { CreatorPlatform, CreatorProfile } from "../../components/creator-profile-data";
import CreatorPublicProfile from "../../components/creator-public-profile";
import { getAuth } from "@/lib/auth";
import {
  getFreeCreatorProfileIds,
  isEligibleCreatorProfile,
} from "@/lib/creator-access";
import { canAdvertiserViewCreatorProfile } from "@/lib/creator-access-rules";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  creatorProfiles,
  socialAccounts,
} from "@/lib/db/schema";
import { parseSocialMetrics } from "@/lib/social-metrics";
import {
  getActiveSubscriptionForBrand,
  hasSubscriptionUnlockedCreatorProfile,
} from "@/lib/subscriptions";

export const dynamicParams = true;

export function generateMetadata(): Metadata {
  return {
    title: "Creator profile | Influ Market",
    robots: { index: false, follow: true },
  };
}

function formatSocialPlatform(platform: string): CreatorPlatform {
  const platformNames: Record<string, CreatorPlatform> = {
    youtube: "YouTube",
    facebook: "Facebook",
    instagram: "Instagram",
    tiktok: "TikTok",
  };
  const formattedPlatform = platformNames[platform.toLowerCase()];
  if (!formattedPlatform) throw new Error(`Unknown creator social platform: ${platform}`);
  return formattedPlatform;
}

export default async function InfluencerPublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (session?.user.role === "ADMIN") redirect("/admin");
  const db = getDatabase();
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
      hasProfileImage: isNotNull(creatorProfiles.profileImageData),
      videoLinks: creatorProfiles.videoLinks,
    })
    .from(creatorProfiles)
    .where(sql`lower(${creatorProfiles.username}) = ${username.toLowerCase()}`)
    .limit(1);

  if (!profile) notFound();

  const isOwner = Boolean(profile && session?.user.role === "USER" && session.user.accountType === "INFLUENCER" && profile.userId === session.user.id);
  if (profile && !profile.isPublic && !isOwner) notFound();
  if (profile && !isOwner && !(await isEligibleCreatorProfile(profile.id))) notFound();

  let hasActivePackage = false;
  let canUnlockWithPackage = false;
  let hasUnlockedProfile = false;
  let hasFreeAccess = false;
  if (profile && session?.user.role === "USER" && session.user.accountType === "ADVERTISER") {
    const [brandProfile] = await db
      .select({ id: brandProfiles.id })
      .from(brandProfiles)
      .where(eq(brandProfiles.userId, session.user.id))
      .limit(1);
    if (brandProfile) {
      hasFreeAccess = (await getFreeCreatorProfileIds()).has(profile.id);
      const activeSubscription = await getActiveSubscriptionForBrand(brandProfile.id);
      hasActivePackage = Boolean(activeSubscription);
      if (activeSubscription) {
        canUnlockWithPackage = activeSubscription.unlockedProfileCount < activeSubscription.profileLimit;
        hasUnlockedProfile = await hasSubscriptionUnlockedCreatorProfile(activeSubscription.id, profile.id);
      }
    }
  }
  const canViewProfile = isOwner || (
    session?.user.role === "USER" &&
    session.user.accountType === "ADVERTISER" &&
    canAdvertiserViewCreatorProfile({
      hasFreeAccess,
      hasActiveSubscription: hasActivePackage,
      hasCurrentSubscriptionUnlock: hasUnlockedProfile,
    })
  );

  let initialProfile: CreatorProfile | undefined;
  if (profile && canViewProfile) {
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

    initialProfile = {
      username: profile.username,
      displayName: profile.displayName,
      location: profile.location,
      contentCategory: profile.contentCategory,
      bio: profile.bio,
      contactEmail: profile.showContactEmail ? profile.contactEmail : "",
      showContactEmail: profile.showContactEmail,
      profilePicture: profile.hasProfileImage
        ? `/api/creators/${encodeURIComponent(profile.username)}/image`
        : "",
      videoLinks: profile.videoLinks,
      socialAccounts: accounts.map((account) => ({
        platform: formatSocialPlatform(account.platform),
        handle: account.handle,
        profileUrl: account.profileUrl,
        metrics: parseSocialMetrics(account.metrics),
      })),
    };
  }

  if (session?.user.role === "USER" && session.user.accountType === "INFLUENCER") {
    const [ownProfile] = await getDatabase()
      .select({ username: creatorProfiles.username })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.userId, session.user.id))
      .limit(1);

    if (!ownProfile) redirect("/influencer/dashboard");
    if (ownProfile.username.toLowerCase() !== username.toLowerCase()) {
      redirect("/influencer/dashboard");
    }

    return <CreatorPublicProfile username={username} isOwner initialProfile={initialProfile} />;
  }
  if (session && (session.user.role !== "USER" || session.user.accountType !== "ADVERTISER")) redirect("/login/brand");
  return (
    <CreatorPublicProfile
      username={username}
      initialProfile={initialProfile}
      isLocked={Boolean(profile && !canViewProfile)}
      hasActivePackage={hasActivePackage}
      canUnlockWithPackage={canUnlockWithPackage}
      creatorProfileId={profile?.id}
      isHiringTeam={session?.user.role === "USER" && session.user.accountType === "ADVERTISER"}
      viewerUserId={session?.user.role === "USER" && session.user.accountType === "ADVERTISER" ? session.user.id : undefined}
    />
  );
}
