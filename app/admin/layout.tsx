import { headers } from "next/headers";
import { redirect } from "next/navigation";
import AdminShell from "../components/admin-shell";
import { getAuth } from "@/lib/auth";

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) redirect("/login/admin");
  if (session.user.role !== "ADMIN" || session.user.status !== "active") redirect("/login/admin");

  return (
    <AdminShell adminName={session.user.name} adminEmail={session.user.email}>
      {children}
    </AdminShell>
  );
}
