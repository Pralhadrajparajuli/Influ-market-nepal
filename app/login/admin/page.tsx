import type { Metadata } from "next";
import SignInForm from "@/app/components/sign-in-form";

export const metadata: Metadata = {
  title: "Administrator sign in | Influ Market",
  robots: { index: false, follow: false },
};

export default function AdminSignInPage() {
  return <SignInForm role="admin" />;
}
