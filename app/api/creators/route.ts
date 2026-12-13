import { desc, inArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles, socialAccounts } from "@/lib/db/schema";

function formatSocialPlatform(platform: string) {
  const platformNames: Record<string, string> = {
    youtube: "YouTube",
    facebook: "Facebook",
    instagram: "Instagram",
    tiktok: "TikTok",
  };
  return platformNames[platform.toLowerCase()] ?? platform;
}

function getFollowerCount(metrics: Record<string, string | number | null>) {
  const followerMetric = Object.entries(metrics).find(([key]) =>
    ["followers", "followercount", "followerscount", "subscribers", "subscribercount"].includes(
      key.toLowerCase().replace(/[_\s-]/g, ""),
    ),
  )?.[1];

  if (typeof followerMetric === "number" && Number.isFinite(followerMetric)) return followerMetric;
  if (typeof followerMetric === "string") {
    const parsed = Number(followerMetric.replaceAll(",", ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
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
  const profiles = username
    ? await profileQuery.where(sql`lower(${creatorProfiles.username}) = ${username}`)
    : await profileQuery;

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
        .where(inArray(socialAccounts.creatorProfileId, profiles.map((profile) => profile.id)))
    : [];

  const creators = profiles.map((profile) => {
    const socialProfiles = accounts
      .filter((account) => account.creatorProfileId === profile.id)
      .map(({ platform, handle, profileUrl, metrics }) => ({
        platform: formatSocialPlatform(platform),
        handle,
        profileUrl,
        followerCount: getFollowerCount(metrics),
      }));
    const followerCounts = socialProfiles
      .map((account) => account.followerCount)
      .filter((count): count is number => count !== null);

    return {
      ...profile,
      contactEmail: profile.showContactEmail ? profile.contactEmail : "",
      profilePicture: profile.profileImageData
        ? `/api/creators/${encodeURIComponent(profile.username)}/image`
        : "",
      profileImageData: undefined,
      videoLinks: profile.videoLinks,
      socialAccounts: socialProfiles,
      totalFollowers: followerCounts.length ? followerCounts.reduce((sum, count) => sum + count, 0) : null,
    };
  });

  return NextResponse.json({ creators, hasPackage: false });
}
