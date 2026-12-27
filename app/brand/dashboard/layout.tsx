import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import BrandDashboardShell from "../../components/brand-dashboard-shell";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";

export default async function BrandDashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login/brand");
  if (session.user.role === "ADMIN") redirect("/admin");
  if (session.user.role !== "USER" || session.user.accountType !== "ADVERTISER") {
    redirect("/influencer/dashboard");
  }

  const [profile] = await getDatabase()
    .select({ companyName: brandProfiles.companyName })
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);

  if (!profile) redirect("/register/brand?complete=profile");

  return (
    <BrandDashboardShell companyName={profile.companyName} userEmail={session.user.email}>
      {children}
    </BrandDashboardShell>
  );
}
