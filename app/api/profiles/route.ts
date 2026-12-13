import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { brandProfiles, creatorProfiles, socialAccounts } from "@/lib/db/schema";

const socialPlatforms = ["YouTube", "Facebook", "Instagram", "TikTok"] as const;

const creatorProfileSchema = z.object({
  role: z.literal("influencer"),
  username: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
  displayName: z.string().trim().min(1).max(100),
  location: z.string().trim().min(1).max(100),
  contentCategory: z.string().trim().min(1).max(100),
  contactEmail: z.string().trim().email(),
  socialProfiles: z.array(z.object({
    platform: z.enum(socialPlatforms),
    handle: z.string().trim().min(1).max(100),
    url: z.string().url(),
  })).min(1),
  videoLinks: z.array(z.string().url()).max(20),
});

const brandProfileSchema = z.object({
  role: z.literal("brand"),
  companyName: z.string().trim().min(1).max(150),
  industry: z.string().trim().min(1).max(100),
  location: z.string().trim().min(1).max(100),
  website: z.string().url().optional(),
});

const profileSchema = z.discriminatedUnion("role", [creatorProfileSchema, brandProfileSchema]);

function isDuplicateKeyError(error: unknown) {
  return error instanceof Error && /duplicate key|unique constraint/i.test(error.message);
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
  if (session.user.role !== parsed.data.role) {
    return NextResponse.json({ error: "This profile type does not match your account." }, { status: 403 });
  }

  try {
    const db = getDatabase();
    if (parsed.data.role === "influencer") {
      const profile = parsed.data;
      const [savedProfile] = await db.insert(creatorProfiles).values({
        userId: session.user.id,
        username: profile.username,
        displayName: profile.displayName,
        location: profile.location,
        contentCategory: profile.contentCategory,
        contactEmail: profile.contactEmail,
        videoLinks: profile.videoLinks,
      }).onConflictDoUpdate({
        target: creatorProfiles.userId,
        set: {
          username: profile.username,
          displayName: profile.displayName,
          location: profile.location,
          contentCategory: profile.contentCategory,
          contactEmail: profile.contactEmail,
          videoLinks: profile.videoLinks,
          updatedAt: new Date(),
        },
      }).returning({ id: creatorProfiles.id });

      if (!savedProfile) {
        throw new Error("Creator profile save did not return a profile ID.");
      }

      const socialStatements = profile.socialProfiles.map((socialProfile) =>
        db.insert(socialAccounts).values({
          creatorProfileId: savedProfile.id,
          platform: socialProfile.platform.toLowerCase(),
          handle: socialProfile.handle,
          profileUrl: socialProfile.url,
        }).onConflictDoUpdate({
          target: [socialAccounts.creatorProfileId, socialAccounts.platform],
          set: {
            handle: socialProfile.handle,
            profileUrl: socialProfile.url,
            updatedAt: new Date(),
          },
        }),
      );
      await db.batch([socialStatements[0], ...socialStatements.slice(1)]);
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
