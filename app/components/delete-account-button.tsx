"use client";

import { useState } from "react";

export default function DeleteAccountButton() {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function deleteAccount() {
    if (!window.confirm("Permanently delete your account and its saved data? This cannot be undone.")) {
      return;
    }

    setIsDeleting(true);
    setErrorMessage("");
    try {
      const response = await fetch("/api/auth/delete-user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" && result !== null && "message" in result && typeof result.message === "string"
            ? result.message
            : "Your account could not be deleted. Sign in again and retry.";
        throw new Error(message);
      }

      window.location.assign("/");
    } catch (error) {
      console.error("Account deletion failed.", error);
      setErrorMessage(error instanceof Error
        ? error.message
        : "Your account could not be deleted. Please try again.");
      setIsDeleting(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        className="inline-flex min-h-10 items-center justify-center rounded-md border border-red-300/50 bg-red-950/20 px-3 text-[9px] font-bold text-red-100 transition hover:border-red-200 hover:bg-red-950/40 disabled:cursor-not-allowed disabled:opacity-60"
        type="button"
        disabled={isDeleting}
        onClick={() => void deleteAccount()}
      >
        {isDeleting ? "Deleting account..." : "Delete account"}
      </button>
      {errorMessage && (
        <p className="max-w-56 text-right text-[9px] leading-4 text-red-200" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
