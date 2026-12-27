"use client";

import { useState } from "react";
import { LogOut } from "lucide-react";
import { authClient } from "@/lib/auth-client";

type SignOutButtonProps = {
  variant?: "dark" | "light";
  className?: string;
};

export default function SignOutButton({
  variant = "dark",
  className = "",
}: SignOutButtonProps) {
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSignOut() {
    setIsSigningOut(true);
    setErrorMessage("");
    try {
      const { error } = await authClient.signOut();
      if (error) {
        setErrorMessage(error.message || "Unable to sign out. Please try again.");
        return;
      }
      window.location.assign("/");
    } catch (error) {
      console.error("Sign-out request failed.", error);
      setErrorMessage("We couldn’t sign you out. Please check your connection and try again.");
    } finally {
      setIsSigningOut(false);
    }
  }

  const toneClasses = variant === "light"
    ? "border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 hover:text-ink"
    : "border-white/15 bg-white/10 text-white hover:bg-white/15";

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-3 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${toneClasses} ${className}`}
        type="button"
        disabled={isSigningOut}
        onClick={() => void handleSignOut()}
      >
        <LogOut size={14} aria-hidden="true" />
        <span>{isSigningOut ? "Signing out..." : "Sign out"}</span>
      </button>
      {errorMessage && (
        <p
          className={`max-w-56 text-right text-xs leading-4 ${variant === "light" ? "text-red-700" : "text-red-200"}`}
          role="alert"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
