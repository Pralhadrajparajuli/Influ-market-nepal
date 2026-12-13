import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AuthShell from "../../components/auth-shell";
import InfluencerProfileBuilder from "../../components/influencer-profile-builder";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { creatorProfiles } from "@/lib/db/schema";

export const metadata: Metadata = {
  title: "Set up your creator profile | Influ Market",
  description: "Create your public creator profile on Influ Market.",
  robots: { index: false, follow: true },
};

export default async function InfluencerProfileSetupPage() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (session?.user.role === "brand") redirect("/brand/dashboard");
  if (session) {
    const [profile] = await getDatabase()
      .select({ id: creatorProfiles.id })
      .from(creatorProfiles)
      .where(eq(creatorProfiles.userId, session.user.id))
      .limit(1);

    if (!profile) redirect("/register/influencer?complete=profile");
  }

  return (
    <AuthShell backHref="/login" backLabel="Back to account options">
      <InfluencerProfileBuilder />
    </AuthShell>
  );
}
