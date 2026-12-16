import type { Metadata } from "next";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { CreatorPlatform, CreatorProfile } from "../../components/creator-profile-data";
import { marketplaceCreators } from "../../components/creator-marketplace-data";
import CreatorPublicProfile from "../../components/creator-public-profile";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles, socialAccounts } from "@/lib/db/schema";
import { parseSocialMetrics } from "@/lib/social-metrics";

export const dynamicParams = true;

export function generateStaticParams() {
  return marketplaceCreators.map(({ username }) => ({ username }));
}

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

  if (profile && !profile.isPublic && profile.userId !== session?.user.id) notFound();

  let initialProfile: CreatorProfile | undefined;
  if (profile) {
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

  if (session?.user.role === "influencer") {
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
  if (session && session.user.role !== "brand") redirect("/login/brand");
  return (
    <CreatorPublicProfile
      username={username}
      initialProfile={initialProfile}
      isHiringTeam={session?.user.role === "brand"}
      viewerUserId={session?.user.role === "brand" ? session.user.id : undefined}
    />
  );
}
