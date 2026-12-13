import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SignInForm from "../../components/sign-in-form";
import { accountRoles, isAccountRole } from "../../components/account-types";

type SignInPageProps = {
  params: Promise<{ role: string }>;
};

export function generateStaticParams() {
  return accountRoles.map((role) => ({ role }));
}

export async function generateMetadata({ params }: SignInPageProps): Promise<Metadata> {
  const { role } = await params;
  if (!isAccountRole(role)) return { title: "Sign in | Influ Market" };
  return {
    title: role === "influencer"
      ? "Log in as an influencer | Influ Market"
      : "Log in as a brand or hiring team | Influ Market",
    robots: { index: false, follow: true },
  };
}

export default async function SignInPage({ params }: SignInPageProps) {
  const { role } = await params;
  if (!isAccountRole(role)) notFound();
  return <SignInForm role={role} />;
}
