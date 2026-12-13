"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";
import type { AccountRole } from "./account-types";
import AuthShell from "./auth-shell";

const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

type SignInValues = z.infer<typeof signInSchema>;

type SignInFormProps = {
  role: AccountRole;
};

export default function SignInForm({ role }: SignInFormProps) {
  const [notice, setNotice] = useState("");
  const [isOAuthSubmitting, setIsOAuthSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({ resolver: zodResolver(signInSchema) });
  const roleName = role === "influencer" ? "influencer" : "brand or hiring team";
  const inputClassName =
    "min-h-11 w-full rounded border border-stone-300 bg-white px-3 text-[11px] text-ink placeholder:text-stone-400 focus:border-[#91aa52] focus:outline-none focus:ring-4 focus:ring-lime/20";

  async function onSubmit(values: SignInValues) {
    setNotice("");
    try {
      const { data, error } = await authClient.signIn.email({
        email: values.email,
        password: values.password,
      });

      if (error) {
        setNotice(error.message || "Unable to sign in. Check your email and password.");
        return;
      }

      if (!data?.user || data.user.role !== role) {
        await authClient.signOut();
        setNotice(`This account is not registered as a ${roleName}. Choose the correct account type and try again.`);
        return;
      }

      window.location.assign(role === "influencer" ? "/influencer/profile" : "/brand/dashboard");
    } catch (error) {
      console.error("Sign-in request failed.", error);
      setNotice("We couldn’t complete sign-in. Please check your connection and try again.");
    }
  }

  async function signInWithGoogle() {
    setNotice("");
    setIsOAuthSubmitting(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: role === "influencer" ? "/influencer/profile" : "/brand/dashboard",
        newUserCallbackURL: `/register/${role}?complete=profile`,
        errorCallbackURL: `/login/${role}`,
        additionalData: { role },
      });

      if (error) {
        setNotice(error.message || "Unable to continue with Google. Please try again.");
        setIsOAuthSubmitting(false);
      }
    } catch (error) {
      console.error("Google sign-in request failed.", error);
      setNotice("We couldn’t start Google sign-in. Check your connection and try again.");
      setIsOAuthSubmitting(false);
    }
  }

  return (
    <AuthShell backHref="/login" backLabel="Choose another account type">
      <section className="mx-auto w-full max-w-[780px]" aria-labelledby="login-title">
        <header className="mx-auto mb-6 max-w-[675px] text-center">
          <span className="text-[9px] font-bold tracking-[1.8px] text-green-800">WELCOME BACK</span>
          <h1 id="login-title" className="mb-3 mt-3 font-display text-[clamp(34px,5vw,48px)] font-semibold leading-tight tracking-[-2px] text-ink">
            Log in to Influ Market.
          </h1>
          <p className="mx-auto max-w-[470px] text-[12px] leading-7 text-stone-500">Sign in to your {roleName} account to continue.</p>
        </header>
        <form className="mx-auto w-full max-w-[510px] rounded-md border border-stone-200 bg-white p-5 shadow-[0_14px_40px_rgba(38,42,32,.04)] sm:p-7" noValidate onSubmit={handleSubmit(onSubmit)}>
          <span className="mb-5 inline-flex rounded-sm bg-lime/20 px-2.5 py-2 text-[9px] font-bold text-green-900">
            {role === "influencer" ? "CREATOR ACCOUNT" : "BRAND & HIRING ACCOUNT"}
          </span>
          <button
            className="mb-5 flex min-h-[45px] w-full items-center justify-center gap-3 rounded-sm border border-stone-300 bg-white px-4 text-[11px] font-bold text-ink transition hover:border-stone-500 disabled:cursor-not-allowed disabled:opacity-60"
            type="button"
            disabled={isOAuthSubmitting}
            onClick={() => void signInWithGoogle()}
          >
            <span className="grid size-5 place-items-center rounded-full border border-stone-200 text-[11px] font-bold text-blue-700" aria-hidden="true">G</span>
            {isOAuthSubmitting ? "Connecting to Google..." : "Continue with Google"}
          </button>
          <div className="mb-5 flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-stone-200" />
            <span className="text-[8px] font-bold tracking-[1px] text-stone-400">OR USE EMAIL</span>
            <span className="h-px flex-1 bg-stone-200" />
          </div>
          <fieldset className="grid gap-4 border-0 p-0">
            <legend className="sr-only">Sign-in details</legend>
            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-stone-700" htmlFor="login-email">Email address</label>
              <input className={inputClassName} id="login-email" type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "login-email-error" : undefined} {...register("email")} />
              {errors.email && <span className="text-[9px] text-red-700" id="login-email-error">{errors.email.message}</span>}
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-stone-700" htmlFor="login-password">Password</label>
              <input className={inputClassName} id="login-password" type="password" autoComplete="current-password" placeholder="Your password" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "login-password-error" : undefined} {...register("password")} />
              {errors.password && <span className="text-[9px] text-red-700" id="login-password-error">{errors.password.message}</span>}
            </div>
          </fieldset>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 max-sm:flex-col max-sm:items-stretch">
            <button className="inline-flex min-h-[45px] items-center justify-center gap-2 rounded-sm bg-ink px-5 text-xs font-bold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Signing in..." : "Log in"} <ArrowRight size={15} aria-hidden="true" />
            </button>
            <Link className="text-[10px] font-semibold text-green-900 underline underline-offset-4" href={`/register/${role}`}>
              New to Influ Market? Create an account
            </Link>
          </div>
          {notice && <p className="mt-4 rounded border border-lime-strong bg-lime/15 px-3 py-2.5 text-[10px] leading-5 text-green-900" role="status">{notice}</p>}
        </form>
      </section>
    </AuthShell>
  );
}
