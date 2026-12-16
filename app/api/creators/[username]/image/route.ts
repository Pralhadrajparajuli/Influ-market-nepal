import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles } from "@/lib/db/schema";

type RouteContext = {
  params: Promise<{ username: string }>;
};

const imageDataUrlPattern = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export async function GET(_request: Request, { params }: RouteContext) {
  const { username } = await params;
  const [profile] = await getDatabase()
    .select({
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
  if (!profile.isPublic) {
    const session = await getAuth().api.getSession({ headers: _request.headers });
    if (session?.user.id !== profile.userId) {
      return NextResponse.json(
        { error: "Creator profile image not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }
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
