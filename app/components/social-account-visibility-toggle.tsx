"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type SocialAccountVisibilityToggleProps = {
  platform: string;
  isVisible: boolean;
};

export default function SocialAccountVisibilityToggle({
  platform,
  isVisible: initialVisibility,
}: SocialAccountVisibilityToggleProps) {
  const router = useRouter();
  const [isVisible, setIsVisible] = useState(initialVisibility);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggleVisibility() {
    const nextVisibility = !isVisible;
    setIsSaving(true);
    setError("");

    try {
      const response = await fetch("/api/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform, isVisible: nextVisibility }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Could not update this account's profile visibility.";
        throw new Error(message);
      }

      setIsVisible(nextVisibility);
      router.refresh();
    } catch (caughtError) {
      console.error("Could not update social account visibility.", caughtError);
      setError(caughtError instanceof Error
        ? caughtError.message
        : "Could not update this account's profile visibility.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className="inline-flex min-h-8 items-center rounded-full border border-[#dce6cf] bg-[#f6f9f2] px-3 py-1 text-[9px] font-bold text-green-900 transition hover:bg-[#eaf2df] disabled:cursor-not-allowed disabled:opacity-60"
        type="button"
        aria-pressed={isVisible}
        disabled={isSaving}
        onClick={() => void toggleVisibility()}
      >
        {isSaving ? "Saving..." : isVisible ? "Hide from profile" : "Show on profile"}
      </button>
      {error && <p className="max-w-40 text-right text-[9px] leading-4 text-red-700" role="alert">{error}</p>}
    </div>
  );
}
