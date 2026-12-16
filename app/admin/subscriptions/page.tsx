import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AdminSubscriptionDashboard from "@/app/components/admin-subscription-dashboard";
import { getAuth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Subscription administration | Influ Market",
  robots: { index: false, follow: false },
};

export default async function AdminSubscriptionsPage() {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  if (session.user.role !== "ADMIN" || session.user.status !== "active") redirect("/");

  return <AdminSubscriptionDashboard />;
}
