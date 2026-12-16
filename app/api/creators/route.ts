import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles, socialAccounts } from "@/lib/db/schema";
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

export async function GET(request: Request) {
  const username = new URL(request.url).searchParams.get("username")?.trim().toLowerCase();
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session && !username) {
    return NextResponse.json({ error: "Sign in as a hiring team to browse creator profiles." }, { status: 401 });
  }
  if (session && session.user.role !== "brand" && !username) {
    return NextResponse.json({ error: "Only hiring team accounts can browse creator profiles." }, { status: 403 });
  }

  const db = getDatabase();
  const profileQuery = db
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
    .orderBy(desc(creatorProfiles.createdAt));
  const visibilityFilter = session?.user.role === "influencer"
    ? or(
        eq(creatorProfiles.isPublic, true),
        eq(creatorProfiles.userId, session.user.id),
      )
    : eq(creatorProfiles.isPublic, true);
  const profiles = username
    ? await profileQuery.where(and(
        sql`lower(${creatorProfiles.username}) = ${username}`,
        visibilityFilter,
      ))
    : await profileQuery.where(eq(creatorProfiles.isPublic, true));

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
    const socialProfiles = accounts
      .filter((account) => account.creatorProfileId === profile.id)
      .map(({ platform, handle, profileUrl, metrics }) => {
        const parsedMetrics = parseSocialMetrics(metrics);
        return {
          platform: formatSocialPlatform(platform),
          handle,
          profileUrl,
          followerCount: parsedMetrics.followerCount,
          metrics: parsedMetrics,
        };
      });
    const summary = summarizeCreatorMetrics(socialProfiles);

    return {
      ...profile,
      contactEmail: profile.showContactEmail ? profile.contactEmail : "",
      profilePicture: profile.profileImageData
        ? `/api/creators/${encodeURIComponent(profile.username)}/image`
        : "",
      profileImageData: undefined,
      videoLinks: profile.videoLinks,
      socialAccounts: socialProfiles,
      totalFollowers: summary.totalFollowers,
      averageViewsPerPost: summary.averageViewsPerPost,
      averageLikesPerPost: summary.averageLikesPerPost,
      engagementRate: summary.engagementRate,
    };
  });

  return NextResponse.json({ creators, hasPackage: false });
}
