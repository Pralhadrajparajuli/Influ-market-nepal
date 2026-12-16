"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function SignOutButton() {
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

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className="inline-flex min-h-10 items-center justify-center rounded-md border border-white/20 bg-white/10 px-3 text-[9px] font-bold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60"
        type="button"
        disabled={isSigningOut}
        onClick={() => void handleSignOut()}
      >
        {isSigningOut ? "Signing out..." : "Sign out"}
      </button>
      {errorMessage && (
        <p className="max-w-56 text-right text-[9px] leading-4 text-red-200" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
