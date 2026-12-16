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

export default async function InfluencerProfileSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ complete?: string; create?: string; edit?: string }>;
}) {
  const { complete, create, edit } = await searchParams;
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login/influencer");
  if (session.user.role === "ADMIN") redirect("/admin");
  if (session.user.role !== "USER" || session.user.accountType !== "INFLUENCER") redirect("/brand/dashboard");
  const [profile] = await getDatabase()
    .select({ id: creatorProfiles.id })
    .from(creatorProfiles)
    .where(eq(creatorProfiles.userId, session.user.id))
    .limit(1);

  if (profile && (complete === "profile" || edit !== "1")) redirect("/influencer/dashboard");
  if (!profile && create !== "1") redirect("/influencer/dashboard");

  return (
    <AuthShell backHref="/influencer/dashboard" backLabel="Back to dashboard">
      <InfluencerProfileBuilder />
    </AuthShell>
  );
}
