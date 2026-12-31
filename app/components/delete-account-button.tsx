"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

type DeleteAccountButtonProps = {
  variant?: "dark" | "light" | "sidebar" | "dark-sidebar";
};

export default function DeleteAccountButton({
  variant = "dark",
}: DeleteAccountButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function deleteAccount() {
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

  if (variant === "sidebar" || variant === "dark-sidebar") {
    const isDarkSidebar = variant === "dark-sidebar";
    return (
      <div className="space-y-2">
        {!confirming ? (
          <button
            className={`inline-flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition ${
              isDarkSidebar
                ? "text-white/55 hover:bg-red-500/15 hover:text-red-200"
                : "text-stone-500 hover:bg-red-50 hover:text-red-700"
            }`}
            type="button"
            onClick={() => {
              setConfirming(true);
              setErrorMessage("");
            }}
          >
            <Trash2 size={13} aria-hidden="true" />
            Delete account
          </button>
        ) : (
          <div
            className={`rounded-lg border p-2.5 ${
              isDarkSidebar
                ? "border-red-400/30 bg-red-950/60 text-red-100"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            <p className="text-xs font-medium">Permanently delete account?</p>
            <p className={`mt-0.5 text-[11px] leading-4 ${isDarkSidebar ? "text-red-200/80" : "text-red-700"}`}>
              This removes all profile and conversation data.
            </p>
            <div className="mt-2 flex items-center gap-2">
              <button
                className="inline-flex h-7 items-center rounded-md bg-red-600 px-2.5 text-xs font-medium text-white transition hover:bg-red-700 disabled:opacity-60"
                type="button"
                disabled={isDeleting}
                onClick={() => void deleteAccount()}
              >
                {isDeleting ? "Deleting..." : "Confirm"}
              </button>
              <button
                className={`inline-flex h-7 items-center rounded-md border px-2.5 text-xs font-medium transition disabled:opacity-60 ${
                  isDarkSidebar
                    ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
                    : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                }`}
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirming(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {errorMessage && (
          <p className={`text-xs leading-4 ${isDarkSidebar ? "text-red-200" : "text-red-700"}`} role="alert">
            {errorMessage}
          </p>
        )}
      </div>
    );
  }

  const triggerClasses = variant === "light"
    ? "border-red-200 bg-white text-red-700 hover:bg-red-50"
    : "border-red-300/50 bg-red-950/20 text-red-100 hover:border-red-200 hover:bg-red-950/40";

  return (
    <div className="flex flex-col items-end gap-1.5">
      {!confirming ? (
        <button
          className={`inline-flex h-9 items-center justify-center rounded-lg border px-3 text-[13px] font-medium transition disabled:cursor-not-allowed disabled:opacity-60 ${triggerClasses}`}
          type="button"
          disabled={isDeleting}
          onClick={() => {
            setConfirming(true);
            setErrorMessage("");
          }}
        >
          Delete account
        </button>
      ) : (
        <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-900">
          <span className="font-medium">Delete permanently?</span>
          <button
            className="rounded bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
            type="button"
            disabled={isDeleting}
            onClick={() => void deleteAccount()}
          >
            {isDeleting ? "Deleting..." : "Confirm"}
          </button>
          <button
            className="rounded border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
            type="button"
            disabled={isDeleting}
            onClick={() => setConfirming(false)}
          >
            Cancel
          </button>
        </div>
      )}
      {errorMessage && (
        <p className={`max-w-56 text-right text-xs leading-4 ${variant === "light" ? "text-red-700" : "text-red-200"}`} role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
