import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles, socialAccounts, socialConnections } from "@/lib/db/schema";
import {
  decryptOAuthToken,
  encryptOAuthToken,
  fetchYoutubeData,
  getYoutubeOAuthConfig,
} from "@/lib/youtube-oauth";
import { buildStoredSocialMetrics, parseMetricNumber } from "@/lib/social-metrics";

const tokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number(),
  refresh_token: z.string().optional(),
});

const channelResponseSchema = z.object({
  items: z.array(z.object({
    id: z.string(),
    snippet: z.object({
      title: z.string(),
      customUrl: z.string().optional(),
    }).optional(),
    statistics: z.object({
      subscriberCount: z.string().optional(),
    }).optional(),
    contentDetails: z.object({
      relatedPlaylists: z.object({
        uploads: z.string().optional(),
      }).optional(),
    }).optional(),
  })).optional(),
});

const playlistItemsResponseSchema = z.object({
  items: z.array(z.object({
    contentDetails: z.object({
      videoId: z.string().optional(),
    }).optional(),
  })).optional(),
});

const videosResponseSchema = z.object({
  items: z.array(z.object({
    statistics: z.object({
      viewCount: z.string().optional(),
      likeCount: z.string().optional(),
    }).optional(),
  })).optional(),
});

function averageMetric(values: Array<number | null>): number | null {
  const availableValues = values.filter((value): value is number => value !== null);
  if (!availableValues.length) return null;
  return Math.round(availableValues.reduce((sum, value) => sum + value, 0) / availableValues.length);
}

export async function POST(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in before fetching YouTube metrics." }, { status: 401 });
  }
  if (session.user.role !== "USER" || session.user.accountType !== "INFLUENCER") {
    return NextResponse.json({ error: "Only creator accounts can fetch YouTube metrics." }, { status: 403 });
  }

  let oauthConfig: ReturnType<typeof getYoutubeOAuthConfig>;
  try {
    oauthConfig = getYoutubeOAuthConfig();
  } catch (error) {
    console.error("YouTube account connection is not configured.", error);
    return NextResponse.json({
      error: "YouTube verification is not available yet. Please try again later.",
    }, { status: 503 });
  }

  const db = getDatabase();
  const [profile] = await db
    .select({ id: creatorProfiles.id })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.userId, session.user.id))
    .limit(1);
  if (!profile) {
    return NextResponse.json({ error: "Create your creator profile before fetching YouTube metrics." }, { status: 404 });
  }

  const [connection] = await db
    .select({
      id: socialConnections.id,
      externalAccountId: socialConnections.externalAccountId,
      accessTokenEncrypted: socialConnections.accessTokenEncrypted,
      refreshTokenEncrypted: socialConnections.refreshTokenEncrypted,
      accessTokenExpiresAt: socialConnections.accessTokenExpiresAt,
    })
    .from(socialConnections)
    .where(and(
      eq(socialConnections.creatorProfileId, profile.id),
      eq(socialConnections.provider, "youtube"),
    ))
    .limit(1);
  if (!connection) {
    return NextResponse.json({
      error: "First connect and verify the YouTube account that owns this channel, then fetch metrics.",
    }, { status: 409 });
  }

  try {
    let accessToken = decryptOAuthToken(connection.accessTokenEncrypted, oauthConfig.encryptionKey);
    if (
      connection.accessTokenExpiresAt &&
      connection.accessTokenExpiresAt.getTime() <= Date.now() + 60_000
    ) {
      if (!connection.refreshTokenEncrypted) {
        return NextResponse.json({ error: "Reconnect your YouTube account to refresh its authorization." }, { status: 409 });
      }

      const refreshToken = decryptOAuthToken(connection.refreshTokenEncrypted, oauthConfig.encryptionKey);
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: oauthConfig.clientId,
          client_secret: oauthConfig.clientSecret,
          refresh_token: refreshToken,
          grant_type: "refresh_token",
        }),
        cache: "no-store",
      });
      if (!tokenResponse.ok) {
        throw new Error(`Google OAuth token refresh failed with status ${tokenResponse.status}.`);
      }

      const refreshed = tokenResponseSchema.parse(await tokenResponse.json());
      accessToken = refreshed.access_token;
      await db.update(socialConnections).set({
        accessTokenEncrypted: encryptOAuthToken(accessToken, oauthConfig.encryptionKey),
        ...(refreshed.refresh_token
          ? { refreshTokenEncrypted: encryptOAuthToken(refreshed.refresh_token, oauthConfig.encryptionKey) }
          : {}),
        accessTokenExpiresAt: new Date(Date.now() + refreshed.expires_in * 1000),
        updatedAt: new Date(),
      }).where(eq(socialConnections.id, connection.id));
    }

    const channelData = channelResponseSchema.parse(await fetchYoutubeData<unknown>(
      "channels",
      { part: "statistics,contentDetails,snippet", id: connection.externalAccountId },
      accessToken,
    ));
    const channel = channelData.items?.find((item) => item.id === connection.externalAccountId);
    if (!channel) {
      return NextResponse.json({ error: "The connected YouTube channel is no longer available." }, { status: 404 });
    }

    let averageViews: number | null = null;
    let averageLikes: number | null = null;
    const uploadsPlaylistId = channel.contentDetails?.relatedPlaylists?.uploads;
    if (uploadsPlaylistId) {
      const uploadsData = playlistItemsResponseSchema.parse(await fetchYoutubeData<unknown>(
        "playlistItems",
        { part: "contentDetails", playlistId: uploadsPlaylistId, maxResults: "10" },
        accessToken,
      ));
      const videoIds = (uploadsData.items ?? [])
        .map((item) => item.contentDetails?.videoId)
        .filter((videoId): videoId is string => Boolean(videoId));

      if (videoIds.length) {
        const videosData = videosResponseSchema.parse(await fetchYoutubeData<unknown>(
          "videos",
          { part: "statistics", id: videoIds.join(",") },
          accessToken,
        ));
        const videoStats = videosData.items ?? [];
        averageViews = averageMetric(videoStats.map((video) => parseMetricNumber(video.statistics?.viewCount)));
        averageLikes = averageMetric(videoStats.map((video) => parseMetricNumber(video.statistics?.likeCount)));
      }
    }

    const metrics = {
      followerCount: parseMetricNumber(channel.statistics?.subscriberCount),
      averageViews,
      averageLikes,
    };
    const [savedAccount] = await db.update(socialAccounts).set({
      metrics: buildStoredSocialMetrics({ platform: "YouTube", ...metrics }),
      lastSyncedAt: new Date(),
      updatedAt: new Date(),
    }).where(and(
      eq(socialAccounts.creatorProfileId, profile.id),
      eq(socialAccounts.platform, "youtube"),
      eq(socialAccounts.externalAccountId, connection.externalAccountId),
    )).returning({ id: socialAccounts.id });
    if (!savedAccount) {
      throw new Error("Verified YouTube metrics could not be saved to the linked social account.");
    }

    return NextResponse.json({
      channel: {
        handle: channel.snippet?.customUrl ?? channel.id,
        profileUrl: `https://www.youtube.com/channel/${channel.id}`,
      },
      metrics,
    });
  } catch (error) {
    console.error("Failed to fetch metrics for the connected YouTube channel.", error);
    return NextResponse.json({
      error: "YouTube metrics could not be loaded. Reconnect your channel and try again.",
    }, { status: 502 });
  }
}
