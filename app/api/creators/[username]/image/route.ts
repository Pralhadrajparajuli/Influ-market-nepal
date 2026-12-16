import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import {
  getFreeCreatorProfileIds,
  isEligibleCreatorProfile,
} from "@/lib/creator-access";
import { canAdvertiserViewCreatorProfile } from "@/lib/creator-access-rules";
import { getDatabase } from "@/lib/db";
import { brandProfiles, creatorProfiles } from "@/lib/db/schema";
import {
  getActiveSubscriptionForBrand,
  hasSubscriptionUnlockedCreatorProfile,
} from "@/lib/subscriptions";

type RouteContext = {
  params: Promise<{ username: string }>;
};

const imageDataUrlPattern = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export async function GET(_request: Request, { params }: RouteContext) {
  const { username } = await params;
  const db = getDatabase();
  const [profile] = await db
    .select({
      id: creatorProfiles.id,
      userId: creatorProfiles.userId,
      isPublic: creatorProfiles.isPublic,
      profileImageData: creatorProfiles.profileImageData,
    })
    .from(creatorProfiles)
    .where(sql`lower(${creatorProfiles.username}) = ${username.toLowerCase()}`)
    .limit(1);

  if (!profile?.profileImageData) {
    return NextResponse.json(
      { error: "Creator profile image not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  const session = await getAuth().api.getSession({ headers: _request.headers });
  const isOwner = session?.user.id === profile.userId;
  if (!profile.isPublic && !isOwner) {
    return NextResponse.json(
      { error: "Creator profile image not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!isOwner && !(await isEligibleCreatorProfile(profile.id))) {
    return NextResponse.json(
      { error: "Creator profile image not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  let canView = isOwner;
  if (!isOwner && session?.user.role === "USER" && session.user.accountType === "ADVERTISER" && profile.isPublic) {
    const [brandProfile] = await db
      .select({ id: brandProfiles.id })
      .from(brandProfiles)
      .where(eq(brandProfiles.userId, session.user.id))
      .limit(1);
    if (brandProfile) {
      const hasFreeAccess = (await getFreeCreatorProfileIds()).has(profile.id);
      const activeSubscription = hasFreeAccess ? undefined : await getActiveSubscriptionForBrand(brandProfile.id);
      canView = canAdvertiserViewCreatorProfile({
        hasFreeAccess,
        hasActiveSubscription: Boolean(activeSubscription),
        hasCurrentSubscriptionUnlock: activeSubscription
          ? await hasSubscriptionUnlockedCreatorProfile(activeSubscription.id, profile.id)
          : false,
      });
    }
  }
  if (!canView) {
    return NextResponse.json(
      { error: "Creator profile image not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  const match = imageDataUrlPattern.exec(profile.profileImageData);
  if (!match) {
    console.error("Stored creator profile image is not a supported image data URL.", { username });
    return NextResponse.json(
      { error: "Creator profile image is invalid." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  const image = Buffer.from(match[2], "base64");
  return new NextResponse(image, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Length": String(image.byteLength),
      "Content-Type": match[1],
      "X-Content-Type-Options": "nosniff",
    },
  });
}
