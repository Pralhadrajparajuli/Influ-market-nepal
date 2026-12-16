import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles, oauthStates } from "@/lib/db/schema";
import {
  createCodeChallenge,
  getYoutubeOAuthConfig,
  hashOAuthState,
} from "@/lib/youtube-oauth";

export async function GET(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    const appUrl = process.env.APP_URL || process.env.BETTER_AUTH_URL;
    if (!appUrl) return NextResponse.json({ error: "The app URL is not configured." }, { status: 503 });
    return NextResponse.redirect(new URL("/login/influencer", appUrl));
  }
  if (session.user.role !== "USER" || session.user.accountType !== "INFLUENCER") {
    return NextResponse.json({ error: "Only creator accounts can connect a YouTube channel." }, { status: 403 });
  }

  let oauthConfig: ReturnType<typeof getYoutubeOAuthConfig>;
  try {
    oauthConfig = getYoutubeOAuthConfig();
  } catch (error) {
    console.error("YouTube account connection is not configured.", error);
    const appUrl = process.env.APP_URL || process.env.BETTER_AUTH_URL;
    if (appUrl) {
      const profileUrl = new URL("/influencer/profile", appUrl);
      profileUrl.searchParams.set("edit", "1");
      profileUrl.searchParams.set("youtube", "setup_required");
      return NextResponse.redirect(profileUrl);
    }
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
    return NextResponse.redirect(new URL("/influencer/profile?create=1", oauthConfig.redirectUri));
  }

  const state = randomBytes(32).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  await db.insert(oauthStates).values({
    stateHash: hashOAuthState(state),
    userId: session.user.id,
    provider: "youtube",
    codeVerifier,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  });

  const authorizationUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorizationUrl.search = new URLSearchParams({
    client_id: oauthConfig.clientId,
    redirect_uri: oauthConfig.redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/youtube.readonly",
    state,
    code_challenge: createCodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    access_type: "offline",
    prompt: "select_account consent",
  }).toString();

  return NextResponse.redirect(authorizationUrl);
}
