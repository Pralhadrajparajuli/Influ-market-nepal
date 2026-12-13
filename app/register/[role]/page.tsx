import type { Metadata } from "next";
import { notFound } from "next/navigation";
import RegistrationForm from "../../components/registration-form";
import { accountRoles, isAccountRole } from "../../components/account-types";

type RegistrationPageProps = {
  params: Promise<{ role: string }>;
};

export function generateStaticParams() {
  return accountRoles.map((role) => ({ role }));
}

export async function generateMetadata({ params }: RegistrationPageProps): Promise<Metadata> {
  const { role } = await params;
  if (!isAccountRole(role)) return { title: "Create an account | Influ Market" };
  return {
    title: role === "influencer"
      ? "Join as an influencer | Influ Market"
      : "Join as a brand or hiring team | Influ Market",
    description: role === "influencer"
      ? "Create your Influ Market creator profile and connect with brands."
      : "Create your Influ Market hiring account and find influencers for your next campaign.",
    robots: { index: false, follow: true },
  };
}

export default async function RegistrationPage({
  params,
}: RegistrationPageProps) {
  const { role } = await params;
  if (!isAccountRole(role)) notFound();
  return <RegistrationForm role={role} />;
}
