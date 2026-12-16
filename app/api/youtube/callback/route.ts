import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDatabase } from "@/lib/db";
import { creatorProfiles, oauthStates, socialAccounts, socialConnections } from "@/lib/db/schema";
import {
  encryptOAuthToken,
  fetchYoutubeData,
  getYoutubeOAuthConfig,
  hashOAuthState,
} from "@/lib/youtube-oauth";

const tokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
});

const channelResponseSchema = z.object({
  items: z.array(z.object({
    id: z.string(),
    snippet: z.object({
      title: z.string(),
      customUrl: z.string().optional(),
    }).optional(),
  })).optional(),
});

function profileRedirect(appUrl: string, status: string) {
  const url = new URL("/influencer/profile", appUrl);
  url.searchParams.set("edit", "1");
  url.searchParams.set("youtube", status);
  return NextResponse.redirect(url);
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const state = requestUrl.searchParams.get("state");
  if (!state) {
    return NextResponse.json({ error: "YouTube authorization state is missing." }, { status: 400 });
  }

  let oauthConfig: ReturnType<typeof getYoutubeOAuthConfig>;
  try {
    oauthConfig = getYoutubeOAuthConfig();
  } catch (error) {
    console.error("YouTube account connection is not configured.", error);
    const appUrl = process.env.APP_URL || process.env.BETTER_AUTH_URL;
    if (appUrl) return profileRedirect(appUrl, "setup_required");
    return NextResponse.json({
      error: "YouTube verification is not available yet. Please try again later.",
    }, { status: 503 });
  }

  const db = getDatabase();
  const [oauthState] = await db.delete(oauthStates).where(and(
    eq(oauthStates.stateHash, hashOAuthState(state)),
    eq(oauthStates.provider, "youtube"),
  )).returning({
    userId: oauthStates.userId,
    codeVerifier: oauthStates.codeVerifier,
    expiresAt: oauthStates.expiresAt,
  });
  if (!oauthState || oauthState.expiresAt <= new Date() || !oauthState.codeVerifier) {
    return profileRedirect(oauthConfig.redirectUri, "state_expired");
  }
  if (requestUrl.searchParams.has("error")) {
    return profileRedirect(oauthConfig.redirectUri, "cancelled");
  }

  const code = requestUrl.searchParams.get("code");
  if (!code) {
    return profileRedirect(oauthConfig.redirectUri, "failed");
  }

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: oauthConfig.clientId,
        client_secret: oauthConfig.clientSecret,
        code,
        code_verifier: oauthState.codeVerifier,
        grant_type: "authorization_code",
        redirect_uri: oauthConfig.redirectUri,
      }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) {
      throw new Error(`Google OAuth token exchange failed with status ${tokenResponse.status}.`);
    }
    const tokenData = tokenResponseSchema.parse(await tokenResponse.json());

    const [profile] = await db
      .select({ id: creatorProfiles.id })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.userId, oauthState.userId))
      .limit(1);
    if (!profile) {
      return profileRedirect(oauthConfig.redirectUri, "profile_required");
    }

    const ownedChannels = channelResponseSchema.parse(await fetchYoutubeData<unknown>(
      "channels",
      { part: "id,snippet", mine: "true" },
      tokenData.access_token,
    ));
    const linkedChannel = ownedChannels.items?.[0];
    if (!linkedChannel) {
      return profileRedirect(oauthConfig.redirectUri, "no_channel");
    }

    const [existingConnection] = await db
      .select({ refreshTokenEncrypted: socialConnections.refreshTokenEncrypted })
      .from(socialConnections)
      .where(and(
        eq(socialConnections.creatorProfileId, profile.id),
        eq(socialConnections.provider, "youtube"),
      ))
      .limit(1);
    const encryptedRefreshToken = tokenData.refresh_token
      ? encryptOAuthToken(tokenData.refresh_token, oauthConfig.encryptionKey)
      : existingConnection?.refreshTokenEncrypted;
    if (!encryptedRefreshToken) {
      return profileRedirect(oauthConfig.redirectUri, "reconnect");
    }

    const [connection] = await db.insert(socialConnections).values({
      creatorProfileId: profile.id,
      provider: "youtube",
      externalAccountId: linkedChannel.id,
      accessTokenEncrypted: encryptOAuthToken(tokenData.access_token, oauthConfig.encryptionKey),
      refreshTokenEncrypted: encryptedRefreshToken,
      accessTokenExpiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
      scopes: tokenData.scope?.split(" ").filter(Boolean) ?? ["https://www.googleapis.com/auth/youtube.readonly"],
    }).onConflictDoUpdate({
      target: [socialConnections.creatorProfileId, socialConnections.provider],
      set: {
        externalAccountId: linkedChannel.id,
        accessTokenEncrypted: encryptOAuthToken(tokenData.access_token, oauthConfig.encryptionKey),
        refreshTokenEncrypted: encryptedRefreshToken,
        accessTokenExpiresAt: new Date(Date.now() + tokenData.expires_in * 1000),
        scopes: tokenData.scope?.split(" ").filter(Boolean) ?? ["https://www.googleapis.com/auth/youtube.readonly"],
        updatedAt: new Date(),
      },
    }).returning({ id: socialConnections.id });

    if (!connection) {
      throw new Error("YouTube connection save did not return a connection ID.");
    }
    const [savedAccount] = await db.insert(socialAccounts).values({
      creatorProfileId: profile.id,
      connectionId: connection.id,
      externalAccountId: linkedChannel.id,
      displayName: linkedChannel.snippet?.title ?? null,
      handle: linkedChannel.snippet?.customUrl ?? linkedChannel.id,
      profileUrl: `https://www.youtube.com/channel/${linkedChannel.id}`,
      metrics: {},
      lastSyncedAt: null,
      platform: "youtube",
    }).onConflictDoUpdate({
      target: [socialAccounts.creatorProfileId, socialAccounts.platform],
      set: {
        connectionId: connection.id,
        externalAccountId: linkedChannel.id,
        displayName: linkedChannel.snippet?.title ?? null,
        handle: linkedChannel.snippet?.customUrl ?? linkedChannel.id,
        profileUrl: `https://www.youtube.com/channel/${linkedChannel.id}`,
        metrics: {},
        lastSyncedAt: null,
        updatedAt: new Date(),
      },
    }).returning({ id: socialAccounts.id });
    if (!savedAccount) {
      throw new Error("Verified YouTube profile could not be saved.");
    }

    return profileRedirect(oauthConfig.redirectUri, "connected");
  } catch (error) {
    console.error("Failed to verify and connect the YouTube channel.", error);
    return profileRedirect(oauthConfig.redirectUri, "failed");
  }
}
