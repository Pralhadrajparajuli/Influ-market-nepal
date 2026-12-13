import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { MapPin } from "lucide-react";
import AuthShell from "../../components/auth-shell";
import CreatorMarketplace from "../../components/creator-marketplace";
import { getAuth } from "@/lib/auth";
import { getDatabase } from "@/lib/db";
import { brandProfiles } from "@/lib/db/schema";

export const metadata: Metadata = {
  title: "Brand dashboard | Influ Market",
  description: "Manage your Influ Market brand account.",
  robots: { index: false, follow: false },
};

export default async function BrandDashboardPage() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login/brand");
  if (session.user.role !== "brand") redirect("/influencer/profile");

  const [profile] = await getDatabase()
    .select()
    .from(brandProfiles)
    .where(eq(brandProfiles.userId, session.user.id))
    .limit(1);

  if (!profile) redirect("/register/brand?complete=profile");

  return (
    <AuthShell backHref="/" backLabel="Marketplace home">
      <section className="mx-auto w-full max-w-[1160px]" aria-labelledby="brand-dashboard-title">
        <div className="rounded-md border border-stone-200 bg-white p-6 shadow-[0_14px_40px_rgba(38,42,32,.04)] sm:p-9">
          <span className="text-[9px] font-bold tracking-[1.8px] text-green-800">
            BRAND & HIRING SPACE
          </span>
          <h1 id="brand-dashboard-title" className="mb-3 mt-3 font-display text-[clamp(34px,5vw,48px)] font-semibold leading-tight tracking-[-2px] text-ink">
            Welcome, {profile?.companyName ?? session.user.name}.
          </h1>
          <p className="max-w-[540px] text-[12px] leading-7 text-stone-500">
            Your brand account is ready. Your profile details are saved to Influ Market.
          </p>

          {profile ? (
            <dl className="mt-7 grid gap-4 rounded border border-stone-200 bg-stone-50 p-4 sm:grid-cols-2">
              <div>
                <dt className="text-[9px] font-bold tracking-wide text-stone-500">INDUSTRY</dt>
                <dd className="mt-1 text-[12px] font-semibold text-ink">{profile.industry}</dd>
              </div>
              <div>
                <dt className="text-[9px] font-bold tracking-wide text-stone-500">LOCATION</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-[12px] font-semibold text-ink">
                  <MapPin size={13} aria-hidden="true" /> {profile.location}
                </dd>
              </div>
              {profile.website && (
                <div className="sm:col-span-2">
                  <dt className="text-[9px] font-bold tracking-wide text-stone-500">WEBSITE</dt>
                  <dd className="mt-1">
                    <a className="text-[12px] font-semibold text-green-900 underline underline-offset-4" href={profile.website} target="_blank" rel="noreferrer">
                      {profile.website}
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          ) : null}

        </div>

        <CreatorMarketplace />
      </section>
    </AuthShell>
  );
}
