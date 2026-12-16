import { and, eq, notInArray, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import {
  brandProfiles,
  creatorProfiles,
  socialAccounts,
  socialConnections,
  user,
} from "@/lib/db/schema";
import { buildStoredSocialMetrics, parseSocialMetrics } from "@/lib/social-metrics";
import { getYoutubeChannelLookup } from "@/lib/youtube-oauth";

const socialPlatforms = ["YouTube", "Facebook", "Instagram", "TikTok"] as const;

function formatSocialPlatform(platform: string) {
  const platformNames: Record<string, string> = {
    youtube: "YouTube",
    facebook: "Facebook",
    instagram: "Instagram",
    tiktok: "TikTok",
  };
  return platformNames[platform.toLowerCase()] ?? platform;
}

const creatorProfileSchema = z.object({
  role: z.literal("influencer"),
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  displayName: z.string().trim().min(1).max(100),
  location: z.string().trim().min(1).max(100),
  contentCategory: z.string().trim().min(1).max(100),
  bio: z.string().trim().max(500).optional(),
  contactEmail: z.string().trim().email(),
  showContactEmail: z.boolean().optional(),
  termsAccepted: z.boolean().optional(),
  isPublic: z.boolean().optional(),
  connectYoutubeAfterSave: z.boolean().optional(),
  profilePictureDataUrl: z.string()
    .max(2_800_000)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
    .optional(),
  removeProfilePicture: z.boolean().optional(),
  socialProfiles: z.array(z.object({
    platform: z.enum(socialPlatforms),
    handle: z.string().trim().max(100).optional(),
    url: z.string().url(),
    isVisible: z.boolean().optional(),
    metrics: z.record(z.string(), z.union([z.string(), z.number(), z.null()])).optional(),
  })),
  videoLinks: z.array(z.string().url()).max(20).optional(),
});

const brandProfileSchema = z.object({
  role: z.literal("brand"),
  username: z.string().trim().min(1).max(100),
  companyName: z.string().trim().min(1).max(150),
  industry: z.string().trim().min(1).max(100),
  location: z.string().trim().min(1).max(100),
  website: z.string().url().optional(),
});

const profileSchema = z.discriminatedUnion("role", [creatorProfileSchema, brandProfileSchema]);
const profileVisibilitySchema = z.object({ isPublic: z.boolean() });
const socialAccountVisibilitySchema = z.object({
  platform: z.enum(socialPlatforms),
  isVisible: z.boolean(),
});

function isDuplicateKeyError(error: unknown) {
  return error instanceof Error && /duplicate key|unique constraint/i.test(error.message);
}

export async function GET(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to view your saved profile." }, { status: 401 });
  }

  const db = getDatabase();
  if (session.user.role === "USER" && session.user.accountType === "INFLUENCER") {
    const [profile] = await db
      .select({
        id: creatorProfiles.id,
        displayName: creatorProfiles.displayName,
        username: creatorProfiles.username,
        location: creatorProfiles.location,
        contactEmail: creatorProfiles.contactEmail,
        showContactEmail: creatorProfiles.showContactEmail,
        termsAccepted: creatorProfiles.termsAccepted,
        isPublic: creatorProfiles.isPublic,
        bio: creatorProfiles.bio,
        contentCategory: creatorProfiles.contentCategory,
        profileImageData: creatorProfiles.profileImageData,
        videoLinks: creatorProfiles.videoLinks,
      })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.userId, session.user.id))
      .limit(1);

    if (!profile) {
      return NextResponse.json({ error: "Your creator profile has not been saved yet." }, { status: 404 });
    }

    const accounts = await db
      .select({
        platform: socialAccounts.platform,
        handle: socialAccounts.handle,
        profileUrl: socialAccounts.profileUrl,
        connectionId: socialAccounts.connectionId,
        isVisible: socialAccounts.isVisible,
        metrics: socialAccounts.metrics,
      })
      .from(socialAccounts)
      .where(eq(socialAccounts.creatorProfileId, profile.id));

    return NextResponse.json({
      profile: {
        displayName: profile.displayName,
        username: profile.username,
        location: profile.location,
        contactEmail: profile.contactEmail,
        showContactEmail: profile.showContactEmail,
        termsAccepted: profile.termsAccepted,
        isPublic: profile.isPublic,
        bio: profile.bio,
        contentCategory: profile.contentCategory,
        profilePicture: profile.profileImageData
          ? `/api/creators/${encodeURIComponent(profile.username)}/image`
          : "",
        videoLinks: profile.videoLinks,
        socialAccounts: accounts.map((account) => ({
          platform: formatSocialPlatform(account.platform),
          handle: account.handle,
          profileUrl: account.profileUrl,
          isConnected: account.connectionId !== null,
          isVisible: account.isVisible,
          metrics: parseSocialMetrics(account.metrics),
        })),
      },
    });
  }

  return NextResponse.json({ error: "Only creator accounts can edit this profile." }, { status: 403 });
}

export async function PATCH(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in before changing account visibility." }, { status: 401 });
  }
  if (session.user.role !== "USER" || session.user.accountType !== "INFLUENCER") {
    return NextResponse.json({ error: "Only creator accounts can change profile visibility." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const profileVisibility = profileVisibilitySchema.safeParse(body);
  if (profileVisibility.success) {
    const [profile] = await getDatabase().update(creatorProfiles).set({
      isPublic: profileVisibility.data.isPublic,
      updatedAt: new Date(),
    }).where(eq(creatorProfiles.userId, session.user.id)).returning({
      id: creatorProfiles.id,
    });
    if (!profile) {
      return NextResponse.json({ error: "Create your creator profile before changing its visibility." }, { status: 404 });
    }

    return NextResponse.json({ success: true, isPublic: profileVisibility.data.isPublic });
  }

  const parsed = socialAccountVisibilitySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Social account visibility details are invalid." }, { status: 400 });
  }

  const db = getDatabase();
  const [profile] = await db
    .select({ id: creatorProfiles.id })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.userId, session.user.id))
    .limit(1);
  if (!profile) {
    return NextResponse.json({ error: "Create your creator profile before changing account visibility." }, { status: 404 });
  }

  const [account] = await db.update(socialAccounts).set({
    isVisible: parsed.data.isVisible,
    updatedAt: new Date(),
  }).where(and(
    eq(socialAccounts.creatorProfileId, profile.id),
    eq(socialAccounts.platform, parsed.data.platform.toLowerCase()),
  )).returning({ id: socialAccounts.id });
  if (!account) {
    return NextResponse.json({ error: "That social account was not found on your profile." }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in before creating a profile." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Profile details are invalid.", issues: parsed.error.flatten() }, { status: 400 });
  }
  const expectedAccountType = parsed.data.role === "influencer" ? "INFLUENCER" : "ADVERTISER";
  if (session.user.role !== "USER" || session.user.accountType !== expectedAccountType) {
    return NextResponse.json({ error: "This profile type does not match your account." }, { status: 403 });
  }

  try {
    const db = getDatabase();
    if (parsed.data.role === "influencer") {
      const profile = parsed.data;
      const [existingProfile] = await db
        .select({
          id: creatorProfiles.id,
          hasProfilePicture: sql<boolean>`${creatorProfiles.profileImageData} IS NOT NULL`,
        })
        .from(creatorProfiles)
        .where(eq(creatorProfiles.userId, session.user.id))
        .limit(1);
      if (profile.connectYoutubeAfterSave && existingProfile) {
        return NextResponse.json({
          error: "YouTube can only be connected after saving a new creator profile.",
        }, { status: 400 });
      }
      if (
        !existingProfile &&
        profile.socialProfiles.length === 0 &&
        profile.connectYoutubeAfterSave !== true
      ) {
        return NextResponse.json({ error: "Select at least one social platform before creating your profile." }, { status: 400 });
      }
      let connectedYoutubeChannelId: string | null = null;
      if (!existingProfile && profile.termsAccepted !== true) {
        return NextResponse.json({ error: "Accept the terms before creating your public profile." }, { status: 400 });
      }
      if (profile.removeProfilePicture || (!profile.profilePictureDataUrl && !existingProfile?.hasProfilePicture)) {
        return NextResponse.json({
          error: "Upload your profile picture before saving your public profile.",
        }, { status: 400 });
      }
      if (existingProfile) {
        const [youtubeConnection] = await db
          .select({ externalAccountId: socialConnections.externalAccountId })
          .from(socialConnections)
          .where(and(
            eq(socialConnections.creatorProfileId, existingProfile.id),
            eq(socialConnections.provider, "youtube"),
          ))
          .limit(1);
        connectedYoutubeChannelId = youtubeConnection?.externalAccountId ?? null;
        const submittedYoutube = profile.socialProfiles.find(
          (socialProfile) => socialProfile.platform === "YouTube",
        );
        if (youtubeConnection && submittedYoutube) {
          const submittedChannel = getYoutubeChannelLookup(submittedYoutube.url);
          if (submittedChannel?.parameter !== "id" || submittedChannel.value !== youtubeConnection.externalAccountId) {
            return NextResponse.json({
              error: "Your YouTube profile link must match the channel connected to your account.",
            }, { status: 400 });
          }
        }
      }

      const [savedProfile] = await db.insert(creatorProfiles).values({
        userId: session.user.id,
        username: profile.username,
        displayName: profile.displayName,
        location: profile.location,
        contentCategory: profile.contentCategory,
        bio: profile.bio ?? "",
        contactEmail: profile.contactEmail,
        showContactEmail: profile.showContactEmail ?? false,
        termsAccepted: profile.termsAccepted ?? false,
        isPublic: profile.isPublic ?? true,
        profileImageData: profile.removeProfilePicture ? null : profile.profilePictureDataUrl ?? null,
        videoLinks: profile.videoLinks ?? [],
      }).onConflictDoUpdate({
        target: creatorProfiles.userId,
        set: {
          username: profile.username,
          displayName: profile.displayName,
          location: profile.location,
          contentCategory: profile.contentCategory,
          bio: profile.bio ?? "",
          contactEmail: profile.contactEmail,
          showContactEmail: profile.showContactEmail ?? false,
          ...(profile.termsAccepted ? { termsAccepted: true } : {}),
          ...(profile.isPublic === undefined ? {} : { isPublic: profile.isPublic }),
          ...(profile.removeProfilePicture
            ? { profileImageData: null }
            : profile.profilePictureDataUrl === undefined
              ? {}
              : { profileImageData: profile.profilePictureDataUrl }),
          ...(profile.videoLinks === undefined ? {} : { videoLinks: profile.videoLinks }),
          updatedAt: new Date(),
        },
      }).returning({ id: creatorProfiles.id });

      if (!savedProfile) {
        throw new Error("Creator profile save did not return a profile ID.");
      }

      const platforms = profile.socialProfiles.map((socialProfile) => socialProfile.platform.toLowerCase());
      if (platforms.length > 0) {
        await db.delete(socialAccounts).where(and(
          eq(socialAccounts.creatorProfileId, savedProfile.id),
          notInArray(socialAccounts.platform, platforms),
        ));
      } else {
        await db.delete(socialAccounts)
          .where(eq(socialAccounts.creatorProfileId, savedProfile.id));
      }
      if (!platforms.includes("youtube")) {
        await db.delete(socialConnections).where(and(
          eq(socialConnections.creatorProfileId, savedProfile.id),
          eq(socialConnections.provider, "youtube"),
        ));
      }

      const socialStatements = profile.socialProfiles.map((socialProfile) => {
        const isVerifiedYoutube = socialProfile.platform === "YouTube" && connectedYoutubeChannelId !== null;
        const parsedIncoming = socialProfile.metrics && !isVerifiedYoutube
          ? parseSocialMetrics(socialProfile.metrics)
          : null;
        const normalizedMetrics = parsedIncoming
          ? buildStoredSocialMetrics({
              platform: socialProfile.platform,
              followerCount:
                socialProfile.metrics?.followerCount ?? parsedIncoming.followerCount,
              averageViews:
                socialProfile.metrics?.averageViews ?? parsedIncoming.averageViews,
              averageLikes:
                socialProfile.metrics?.averageLikes ?? parsedIncoming.averageLikes,
            })
          : undefined;

        return db.insert(socialAccounts).values({
          creatorProfileId: savedProfile.id,
          platform: socialProfile.platform.toLowerCase(),
          handle: socialProfile.handle ?? "",
          profileUrl: socialProfile.url,
          isVisible: socialProfile.isVisible ?? true,
          metrics: normalizedMetrics ?? {},
        }).onConflictDoUpdate({
          target: [socialAccounts.creatorProfileId, socialAccounts.platform],
          set: {
            handle: socialProfile.handle ?? "",
            profileUrl: socialProfile.url,
            isVisible: socialProfile.isVisible ?? true,
            ...(normalizedMetrics !== undefined ? { metrics: normalizedMetrics } : {}),
            updatedAt: new Date(),
          },
        });
      });
      const [firstSocialStatement, ...remainingSocialStatements] = socialStatements;
      if (firstSocialStatement) {
        await db.batch([firstSocialStatement, ...remainingSocialStatements]);
      }
    } else {
      const profile = parsed.data;
      await db.insert(brandProfiles).values({
        userId: session.user.id,
        companyName: profile.companyName,
        industry: profile.industry,
        location: profile.location,
        website: profile.website || null,
      }).onConflictDoUpdate({
        target: brandProfiles.userId,
        set: {
          companyName: profile.companyName,
          industry: profile.industry,
          location: profile.location,
          website: profile.website || null,
          updatedAt: new Date(),
        },
      });
      await db.update(user)
        .set({ name: profile.username, updatedAt: new Date() })
        .where(eq(user.id, session.user.id));
    }

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      return NextResponse.json({ error: "A profile with these account details already exists. Check the username or sign in." }, { status: 409 });
    }
    console.error("Failed to save marketplace profile.", error);
    return NextResponse.json({ error: "Unable to save your profile right now. Please try again." }, { status: 500 });
  }
}
