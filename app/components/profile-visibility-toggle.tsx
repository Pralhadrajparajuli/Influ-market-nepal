"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type ProfileVisibilityToggleProps = {
  isPublic: boolean;
};

export default function ProfileVisibilityToggle({
  isPublic: initialVisibility,
}: ProfileVisibilityToggleProps) {
  const router = useRouter();
  const [isPublic, setIsPublic] = useState(initialVisibility);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  async function toggleVisibility() {
    const nextVisibility = !isPublic;
    setIsSaving(true);
    setError("");

    try {
      const response = await fetch("/api/profiles", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic: nextVisibility }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "Could not update your profile visibility.";
        throw new Error(message);
      }

      setIsPublic(nextVisibility);
      router.refresh();
    } catch (caughtError) {
      console.error("Could not update creator profile visibility.", caughtError);
      setError(caughtError instanceof Error
        ? caughtError.message
        : "Could not update your profile visibility.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1 rounded-md border border-white/20 bg-white/10 px-3 py-2">
      <p className="text-[8px] font-bold tracking-wide text-lime">
        Profile is {isPublic ? "public" : "private"}
      </p>
      <button
        className="inline-flex min-h-8 items-center rounded-full bg-lime px-3 py-1 text-[9px] font-bold text-[#14231a] transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
        type="button"
        aria-pressed={isPublic}
        disabled={isSaving}
        onClick={() => void toggleVisibility()}
      >
        {isSaving ? "Saving..." : isPublic ? "Make profile private" : "Make profile public"}
      </button>
      {error && <p className="max-w-40 text-[9px] leading-4 text-red-200" role="alert">{error}</p>}
    </div>
  );
}
