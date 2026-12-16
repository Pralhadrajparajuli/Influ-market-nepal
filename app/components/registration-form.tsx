"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Plus, Trash2, Upload } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";
import {
  buildStoredSocialMetrics,
  getFollowerMetricLabel,
  parseMetricNumber,
  type StoredSocialMetrics,
} from "@/lib/social-metrics";
import { toAccountRole, toAccountType, type AccountRole } from "./account-types";
import {
  creatorContentCategories,
  PENDING_CREATOR_OAUTH_DRAFT_KEY,
} from "./creator-profile-data";
import AuthShell from "./auth-shell";
import { fileInputClassName, formCheckboxClassName, formControlClassName } from "./tailwind-classes";

const socialPlatforms = ["YouTube", "Facebook", "Instagram", "TikTok"] as const;
type SocialPlatform = (typeof socialPlatforms)[number];

const socialProfileSchema = z.object({
  platform: z.enum(socialPlatforms),
  handle: z.string().trim().min(1, "Enter your social media name or username."),
  url: z.string().url("Enter a valid profile URL."),
  followerCount: z.number().min(0).nullable().optional(),
  averageViews: z.number().min(0).nullable().optional(),
  averageLikes: z.number().min(0).nullable().optional(),
});

const registrationBaseSchema = z.object({
  name: z.string().trim().max(100, "Name must be 100 characters or fewer."),
  username: z.string().trim(),
  company: z.string().trim(),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string(),
  location: z.string().trim().max(100, "Location must be 100 characters or fewer."),
  category: z.string(),
  bio: z.string().trim().max(500, "Bio must be 500 characters or fewer."),
  showContactEmail: z.boolean(),
  industry: z.string(),
  website: z.string().url("Enter a valid website URL.").or(z.literal("")),
  socialProfiles: z.array(socialProfileSchema),
  profilePictureSelected: z.boolean(),
  videoLinks: z.array(z.object({
    url: z.string().url("Enter a valid video URL.").or(z.literal("")),
  })).max(20, "Add no more than 20 video links."),
  terms: z.boolean(),
});

function getRegistrationSchema(isInfluencer: boolean, role: AccountRole, isOAuthCompletion: boolean) {
  return registrationBaseSchema.superRefine((values, context) => {
    if (!values.name) {
      context.addIssue({
        code: "custom",
        path: ["name"],
        message: isInfluencer ? "Enter your name." : "Enter a username.",
      });
    }

    if (!isOAuthCompletion && values.password.length < 8) {
      context.addIssue({ code: "custom", path: ["password"], message: "Password must be at least 8 characters." });
    }

    if (!isOAuthCompletion && !values.terms) {
      context.addIssue({ code: "custom", path: ["terms"], message: "Accept the terms to continue." });
    }

    if ((!isInfluencer || isOAuthCompletion) && !values.location) {
      context.addIssue({ code: "custom", path: ["location"], message: "Enter your location." });
    }

    if (isInfluencer && isOAuthCompletion) {
      if (!values.username) {
        context.addIssue({ code: "custom", path: ["username"], message: "Choose your Influ Market username." });
      } else if (values.username.length < 3 || values.username.length > 30) {
        context.addIssue({ code: "custom", path: ["username"], message: "Username must be between 3 and 30 characters." });
      } else if (!/^[a-zA-Z0-9_]+$/.test(values.username)) {
        context.addIssue({ code: "custom", path: ["username"], message: "Use only letters, numbers, and underscores." });
      }
      if (!values.category) {
        context.addIssue({ code: "custom", path: ["category"], message: "Choose your content category." });
      }
      if (!values.bio) {
        context.addIssue({ code: "custom", path: ["bio"], message: "Add a short creator bio." });
      }
      if (values.socialProfiles.length === 0) {
        context.addIssue({ code: "custom", path: ["socialProfiles"], message: "Choose at least one social platform." });
      }
      if (!values.profilePictureSelected) {
        context.addIssue({ code: "custom", path: ["profilePictureSelected"], message: "Choose a profile picture." });
      }
    } else if (!isInfluencer) {
      if (!values.company) {
        context.addIssue({
          code: "custom",
          path: ["company"],
          message: role === "brand" ? "Enter your brand, agency, or company name." : "Enter your firm or investment name.",
        });
      }
      if (!values.industry) {
        context.addIssue({ code: "custom", path: ["industry"], message: "Choose your content category." });
      }
    }
  });
}

type RegistrationValues = z.infer<typeof registrationBaseSchema>;

type ProfilePayload =
  | {
      role: "influencer";
      username: string;
      displayName: string;
      location: string;
      contentCategory: string;
      contactEmail: string;
      bio: string;
      showContactEmail: boolean;
      profilePictureDataUrl?: string;
      socialProfiles: Array<{
        platform: SocialPlatform;
        handle: string;
        url: string;
        metrics?: StoredSocialMetrics;
      }>;
      videoLinks: string[];
    }
  | {
      role: "brand";
      username: string;
      companyName: string;
      industry: string;
      location: string;
      website?: string;
    };

type RegistrationFormProps = {
  role: AccountRole;
};

function readImageAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Selected image did not produce image data."));
      }
    };
    reader.onerror = () => reject(new Error("Selected image could not be read."));
    reader.readAsDataURL(file);
  });
}

export default function RegistrationForm({ role }: RegistrationFormProps) {
  const [notice, setNotice] = useState("");
  const [pendingProfile, setPendingProfile] = useState<ProfilePayload | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isOAuthSubmitting, setIsOAuthSubmitting] = useState(false);
  const [isOAuthCompletion, setIsOAuthCompletion] = useState(false);
  const [isCheckingOAuthSession, setIsCheckingOAuthSession] = useState(false);
  const [profilePicture, setProfilePicture] = useState<File | null>(null);
  const [restoredProfilePictureDataUrl, setRestoredProfilePictureDataUrl] = useState<string | null>(null);
  const [profilePreviewUrl, setProfilePreviewUrl] = useState<string | null>(null);
  const profilePictureInputRef = useRef<HTMLInputElement>(null);
  const isInfluencer = role === "influencer";
  const registrationSchema = useMemo(
    () => getRegistrationSchema(isInfluencer, role, isOAuthCompletion),
    [isInfluencer, isOAuthCompletion, role],
  );
  const {
    control,
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      name: "",
      username: "",
      company: "",
      email: "",
      password: "",
      location: "",
      category: "",
      bio: "",
      showContactEmail: false,
      industry: "",
      website: "",
      socialProfiles: [],
      profilePictureSelected: false,
      videoLinks: [{ url: "" }],
      terms: false,
    },
  });
  const {
    fields: socialProfileFields,
    append: appendSocialProfile,
    remove: removeSocialProfile,
  } = useFieldArray({ control, name: "socialProfiles" });
  const {
    fields: videoLinkFields,
    append: appendVideoLink,
    remove: removeVideoLink,
  } = useFieldArray({ control, name: "videoLinks" });
  const selectedPlatforms = watch("socialProfiles");
  const inputClassName = formControlClassName;

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("complete") !== "profile") return;
    if (isInfluencer) {
      window.location.replace("/influencer/dashboard");
      return;
    }

    setIsOAuthCompletion(true);
    setIsCheckingOAuthSession(true);
    void authClient.getSession()
      .then(({ data, error }) => {
        if (error || !data?.user) {
          window.location.replace(`/login/${role}`);
          return;
        }
        if (data.user.role === "ADMIN") {
          window.location.replace("/admin");
          return;
        }
        const signedInRole = toAccountRole(data.user.accountType);
        if (data.user.role !== "USER" || signedInRole !== role) {
          window.location.replace(signedInRole === "influencer" ? "/influencer/dashboard" : "/brand/dashboard");
          return;
        }

        setValue("name", data.user.name);
        setValue("email", data.user.email);
      })
      .catch((error: unknown) => {
        console.error("Could not load the signed-in account for profile completion.", error);
        setNotice("We couldn’t load your Google account details. Please sign in again.");
      })
      .finally(() => setIsCheckingOAuthSession(false));
  }, [isInfluencer, role, setValue]);

  useEffect(() => {
    if (!profilePicture) {
      setProfilePreviewUrl(restoredProfilePictureDataUrl);
      return;
    }

    const objectUrl = URL.createObjectURL(profilePicture);
    setProfilePreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [profilePicture, restoredProfilePictureDataUrl]);

  function togglePlatform(platform: SocialPlatform) {
    const index = selectedPlatforms.findIndex((selected) => selected.platform === platform);
    if (index >= 0) {
      removeSocialProfile(index);
    } else {
      appendSocialProfile({
        platform,
        handle: "",
        url: "",
        followerCount: null,
        averageViews: null,
        averageLikes: null,
      });
    }
    setNotice("");
  }

  function handleProfilePictureChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    if (file && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      event.currentTarget.value = "";
      setProfilePicture(null);
      setRestoredProfilePictureDataUrl(null);
      setValue("profilePictureSelected", false, { shouldValidate: true });
      setNotice("Choose a JPG, PNG, or WebP image for your profile picture.");
      return;
    }
    if (file && file.size > 2_000_000) {
      event.currentTarget.value = "";
      setProfilePicture(null);
      setRestoredProfilePictureDataUrl(null);
      setValue("profilePictureSelected", false, { shouldValidate: true });
      setNotice("Choose a profile picture up to 2 MB.");
      return;
    }

    setProfilePicture(file);
    setRestoredProfilePictureDataUrl(null);
    setValue("profilePictureSelected", Boolean(file), { shouldValidate: true });
    setNotice("");
  }

  function removeSelectedProfilePicture() {
    setProfilePicture(null);
    setRestoredProfilePictureDataUrl(null);
    setValue("profilePictureSelected", false, { shouldValidate: true });
    if (profilePictureInputRef.current) profilePictureInputRef.current.value = "";
    setNotice("");
  }

  async function saveProfile(profile: ProfilePayload) {
    setIsSavingProfile(true);
    setNotice("");
    try {
      const response = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const result: unknown = await response.json();
      const errorMessage =
        typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "Your account was created, but the profile could not be saved.";

      if (!response.ok) {
        setNotice(errorMessage);
        return;
      }

      if (isOAuthCompletion) {
        try {
          window.sessionStorage.removeItem(PENDING_CREATOR_OAUTH_DRAFT_KEY);
        } catch (error) {
          console.error("Could not clear the completed Google sign-up draft.", error);
        }
      }
      setPendingProfile(null);
      window.location.assign(isInfluencer ? "/influencer/dashboard" : "/brand/dashboard");
    } catch (error) {
      console.error("Profile save request failed.", error);
      setNotice("Your account was created, but the profile could not be saved. Check your connection and retry.");
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function onSubmit(values: RegistrationValues) {
    setNotice("");

    try {
      const profilePictureDataUrl = isInfluencer
        ? profilePicture
          ? await readImageAsDataUrl(profilePicture)
          : restoredProfilePictureDataUrl ?? undefined
        : undefined;

      if (!isOAuthCompletion) {
        const { error: signUpError } = await authClient.signUp.email({
          name: values.name,
          email: values.email,
          password: values.password,
          accountType: toAccountType(role),
          termsAccepted: values.terms,
        });

        if (signUpError) {
          setNotice(signUpError.message || "Unable to create your account. Please check your details and try again.");
          return;
        }

        if (isInfluencer) {
          window.location.assign("/influencer/dashboard");
          return;
        }
      }

      const profile = isInfluencer
        ? ({
            role,
            username: values.username,
            displayName: values.name,
            location: values.location,
            contentCategory: values.category,
            contactEmail: values.email,
            bio: values.bio,
            showContactEmail: values.showContactEmail,
            ...(profilePictureDataUrl ? { profilePictureDataUrl } : {}),
            socialProfiles: values.socialProfiles.map((socialProfile) => ({
              platform: socialProfile.platform,
              handle: socialProfile.handle,
              url: socialProfile.url,
              metrics: buildStoredSocialMetrics({
                platform: socialProfile.platform,
                followerCount: socialProfile.followerCount,
                averageViews: socialProfile.averageViews,
                averageLikes: socialProfile.averageLikes,
              }),
            })),
            videoLinks: values.videoLinks.map(({ url }) => url).filter(Boolean),
          } satisfies ProfilePayload)
        : ({
            role,
            username: values.name,
            companyName: values.company,
            industry: values.industry,
            location: values.location,
            website: values.website || undefined,
          } satisfies ProfilePayload);
      setPendingProfile(profile);
      await saveProfile(profile);
    } catch (error) {
      console.error("Registration request failed.", error);
      setNotice("We couldn’t complete registration. Please check your connection and try again.");
    }
  }

  async function signUpWithGoogle() {
    setNotice("");
    setIsOAuthSubmitting(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: isInfluencer ? "/influencer/dashboard" : "/brand/dashboard",
        newUserCallbackURL: isInfluencer
          ? "/influencer/dashboard"
          : "/register/brand?complete=profile",
        errorCallbackURL: `/register/${role}`,
        requestSignUp: true,
        additionalData: {
          accountType: toAccountType(role),
          ...(watch("terms") ? { termsAccepted: true } : {}),
        },
      });

      if (error) {
        setNotice(error.message || "Unable to continue with Google. Please try again.");
        setIsOAuthSubmitting(false);
      }
    } catch (error) {
      console.error("Google sign-up request failed.", error);
      setNotice("We couldn’t start Google sign-up. Check your connection and try again.");
      setIsOAuthSubmitting(false);
    }
  }

  if (isCheckingOAuthSession) {
    return (
      <p className="py-12 text-center text-[11px] text-stone-500" role="status">
        Loading your Google account…
      </p>
    );
  }

  return (
    <AuthShell backHref="/login" backLabel="Choose another account type">
      <section className="mx-auto w-full max-w-[780px]" aria-labelledby="registration-title">
        <header className="mx-auto mb-6 max-w-[675px] text-center">
          <span className="inline-flex rounded-full bg-[#e8f0db] px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-green-900">
            {isOAuthCompletion
              ? isInfluencer ? "COMPLETE YOUR CREATOR PROFILE" : "COMPLETE YOUR HIRING PROFILE"
              : isInfluencer ? "CREATOR REGISTRATION" : "BRAND & HIRING REGISTRATION"}
          </span>
          <h1 id="registration-title" className="mb-3 mt-3 font-display text-[clamp(32px,5vw,45px)] font-semibold leading-tight tracking-[-2px] text-ink">
            {isOAuthCompletion
              ? "A few more details and your account will be ready."
              : isInfluencer
                ? "Create your creator account."
                : "Meet the creators behind your next big thing."}
          </h1>
          <p className="mx-auto max-w-[470px] text-[12px] leading-7 text-stone-500">
            {isOAuthCompletion
              ? "Your Google account is connected. Complete these profile details to continue."
              : isInfluencer
                ? "Sign up or continue with Google, then create your public profile from your dashboard."
                : "Tell us about your brand, agency, or company and find creators who can bring your ideas to life."}
          </p>
        </header>

        {isOAuthCompletion && (
          <p className="mb-4 rounded-xl border border-lime-strong bg-lime/15 px-4 py-3 text-[10px] leading-5 text-green-950" role="status">
            {isInfluencer
              ? "Signed in with Google. Your name and email are already filled in; complete the remaining profile details."
              : "Signed in with Google. Your username and email are filled in; update your username if needed, then complete the remaining profile details."}
          </p>
        )}

        <form className="rounded-2xl border border-[#dce5d2] bg-white p-5 shadow-[0_20px_55px_rgba(38,42,32,.08)] sm:p-7" noValidate onSubmit={handleSubmit(onSubmit)}>
          <fieldset className="grid gap-4 rounded-xl border border-[#e3e8dc] bg-[#f8faf5] p-4 sm:grid-cols-2 sm:p-5">
            <legend className="sr-only">Account details</legend>
            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-stone-700" htmlFor="full-name">{isInfluencer ? "Your name" : "Username"}</label>
              <input className={inputClassName} id="full-name" autoComplete={isInfluencer ? "name" : "username"} placeholder={isInfluencer ? "e.g. Alex Morgan" : "Choose a username"} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "full-name-error" : undefined} {...register("name")} />
              {errors.name && <span className="text-[9px] text-red-700" id="full-name-error">{errors.name.message}</span>}
            </div>
            {!isInfluencer && (
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-stone-700" htmlFor="company-name">Brand, agency, or company name</label>
                <input className={inputClassName} id="company-name" autoComplete="organization" placeholder="e.g. Sunday Studio" aria-invalid={Boolean(errors.company)} aria-describedby={errors.company ? "company-name-error" : undefined} {...register("company")} />
                {errors.company && <span className="text-[9px] text-red-700" id="company-name-error">{errors.company.message}</span>}
              </div>
            )}
            {isInfluencer && isOAuthCompletion && (
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-stone-700" htmlFor="creator-username">Username</label>
                <input className={inputClassName} id="creator-username" placeholder="Choose your Influ Market username" aria-invalid={Boolean(errors.username)} aria-describedby={errors.username ? "creator-username-error" : undefined} {...register("username")} />
                {errors.username && <span className="text-[9px] text-red-700" id="creator-username-error">{errors.username.message}</span>}
              </div>
            )}
            {!isOAuthCompletion && <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-stone-700" htmlFor="email">{isInfluencer ? "Email address" : "Work email"}</label>
              <input className={inputClassName} id="email" type="email" autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} {...register("email")} />
              {errors.email && <span className="text-[9px] text-red-700" id="email-error">{errors.email.message}</span>}
            </div>}
            {isOAuthCompletion && (
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-stone-700" htmlFor="google-account-email">Google account email</label>
                <input className={inputClassName} id="google-account-email" type="email" autoComplete="email" readOnly {...register("email")} />
              </div>
            )}
            {!isOAuthCompletion && <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-stone-700" htmlFor="password">Create a password</label>
              <input className={inputClassName} id="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : undefined} {...register("password")} />
              {errors.password && <span className="text-[9px] text-red-700" id="password-error">{errors.password.message}</span>}
            </div>}
            {isInfluencer ? (isOAuthCompletion ? (
              <>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="category">Main content category</label>
                  <select className={inputClassName} id="category" aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? "category-error" : undefined} {...register("category")}>
                    <option value="">Choose your content category</option>
                    {creatorContentCategories.map((category) => <option key={category}>{category}</option>)}
                  </select>
                  {errors.category && <span className="text-[9px] text-red-700" id="category-error">{errors.category.message}</span>}
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="location">Location</label>
                  <input className={inputClassName} id="location" autoComplete="address-level2" placeholder="City, country" aria-invalid={Boolean(errors.location)} aria-describedby={errors.location ? "location-error" : undefined} {...register("location")} />
                  {errors.location && <span className="text-[9px] text-red-700" id="location-error">{errors.location.message}</span>}
                </div>
                <div className="flex flex-col gap-2 sm:col-span-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="creator-bio">Creator bio</label>
                  <textarea className={`${inputClassName} min-h-24 resize-y py-3`} id="creator-bio" maxLength={500} placeholder="Tell brands what you create and what makes your community special." aria-invalid={Boolean(errors.bio)} aria-describedby={errors.bio ? "creator-bio-error" : undefined} {...register("bio")} />
                  {errors.bio && <span className="text-[9px] text-red-700" id="creator-bio-error">{errors.bio.message}</span>}
                </div>
                <label className="flex items-start gap-2.5 text-[10px] leading-5 text-stone-500 sm:col-span-2">
                  <input className={`${formCheckboxClassName} mt-1`} type="checkbox" {...register("showContactEmail")} />
                  <span>Show my account email as the collaboration contact on my public profile.</span>
                </label>
              </>
            ) : null) : (
              <>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="content-category">Content category</label>
                  <select className={inputClassName} id="content-category" aria-invalid={Boolean(errors.industry)} aria-describedby={errors.industry ? "content-category-error" : undefined} {...register("industry")}>
                    <option value="">Choose your content category</option>
                    {creatorContentCategories.map((category) => <option key={category}>{category}</option>)}
                  </select>
                  {errors.industry && <span className="text-[9px] text-red-700" id="content-category-error">{errors.industry.message}</span>}
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="location">Location</label>
                  <input className={inputClassName} id="location" autoComplete="address-level2" placeholder="City, country" aria-invalid={Boolean(errors.location)} aria-describedby={errors.location ? "location-error" : undefined} {...register("location")} />
                  {errors.location && <span className="text-[9px] text-red-700" id="location-error">{errors.location.message}</span>}
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="website">
                    Company website <span className="ml-1 text-[8px] font-semibold tracking-wide text-stone-400">OPTIONAL</span>
                  </label>
                  <input className={inputClassName} id="website" type="url" autoComplete="url" placeholder="https://yourbrand.com" aria-invalid={Boolean(errors.website)} aria-describedby={errors.website ? "website-error" : undefined} {...register("website")} />
                  {errors.website && <span className="text-[9px] text-red-700" id="website-error">{errors.website.message}</span>}
                </div>
              </>
            )}
          </fieldset>

          {isInfluencer && isOAuthCompletion && (
            <div className="mt-6 space-y-6">
              <fieldset className="border-0 p-0" aria-describedby="platform-help">
                <legend className="text-[11px] font-bold text-stone-700">Platforms you use</legend>
                <p id="platform-help" className="mb-3 mt-1 text-[10px] text-stone-500">Choose every platform where you share content.</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {socialPlatforms.map((platform) => {
                    const isSelected = selectedPlatforms.some((selected) => selected.platform === platform);
                    return (
                      <label key={platform} className={`flex min-h-[46px] cursor-pointer items-center gap-2 rounded border px-3 text-[10px] font-semibold transition ${isSelected ? "border-green-700 bg-lime/20 text-green-950" : "border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-400"}`}>
                        <input className={formCheckboxClassName} type="checkbox" checked={isSelected} onChange={() => togglePlatform(platform)} />
                        {platform}
                      </label>
                    );
                  })}
                </div>
                {errors.socialProfiles?.message && <p className="mt-2 text-[9px] text-red-700" role="alert">{errors.socialProfiles.message}</p>}
              </fieldset>

              {socialProfileFields.length > 0 && (
                <fieldset className="space-y-3 border-0 p-0">
                  <legend className="mb-3 text-[11px] font-bold text-stone-700">Your social profiles</legend>
                  {socialProfileFields.map((field, index) => (
                    <fieldset key={field.id} className="grid gap-3 rounded border border-stone-200 bg-stone-50 p-4 sm:grid-cols-2">
                      <legend className="px-1 text-[10px] font-bold text-stone-700">{field.platform}</legend>
                      <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-semibold text-stone-600" htmlFor={`social-${index}-handle`}>{field.platform} name or username</label>
                        <input className={inputClassName} id={`social-${index}-handle`} placeholder="@yourname" aria-invalid={Boolean(errors.socialProfiles?.[index]?.handle)} {...register(`socialProfiles.${index}.handle`)} />
                        {errors.socialProfiles?.[index]?.handle && <span className="text-[9px] text-red-700">{errors.socialProfiles[index]?.handle?.message}</span>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-semibold text-stone-600" htmlFor={`social-${index}-url`}>{field.platform} profile link</label>
                        <input className={inputClassName} id={`social-${index}-url`} type="url" placeholder="https://" aria-invalid={Boolean(errors.socialProfiles?.[index]?.url)} {...register(`socialProfiles.${index}.url`)} />
                        {errors.socialProfiles?.[index]?.url && <span className="text-[9px] text-red-700">{errors.socialProfiles[index]?.url?.message}</span>}
                      </div>
                      <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-semibold text-stone-600" htmlFor={`social-${index}-followers`}>
                            {getFollowerMetricLabel(field.platform)}
                          </label>
                          <input
                            className={inputClassName}
                            id={`social-${index}-followers`}
                            type="number"
                            min={0}
                            step={1}
                            placeholder="e.g. 50000"
                            {...register(`socialProfiles.${index}.followerCount`, {
                              setValueAs: parseMetricNumber,
                            })}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-semibold text-stone-600" htmlFor={`social-${index}-avg-views`}>
                            Avg. views / post
                          </label>
                          <input
                            className={inputClassName}
                            id={`social-${index}-avg-views`}
                            type="number"
                            min={0}
                            step={1}
                            placeholder="e.g. 18000"
                            {...register(`socialProfiles.${index}.averageViews`, {
                              setValueAs: parseMetricNumber,
                            })}
                          />
                        </div>
                        <div className="flex flex-col gap-2">
                          <label className="text-[10px] font-semibold text-stone-600" htmlFor={`social-${index}-avg-likes`}>
                            Avg. likes / post
                          </label>
                          <input
                            className={inputClassName}
                            id={`social-${index}-avg-likes`}
                            type="number"
                            min={0}
                            step={1}
                            placeholder="e.g. 2400"
                            {...register(`socialProfiles.${index}.averageLikes`, {
                              setValueAs: parseMetricNumber,
                            })}
                          />
                        </div>
                      </div>
                    </fieldset>
                  ))}
                </fieldset>
              )}

              <div className="grid gap-5 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="profile-picture">Profile picture</label>
                  <div className="flex min-h-[92px] items-center gap-3 rounded border border-dashed border-stone-300 bg-stone-50 p-3">
                    {profilePreviewUrl ? (
                      <div className="relative size-16 shrink-0 overflow-hidden rounded-full">
                        <Image
                          src={profilePreviewUrl}
                          alt="Selected profile picture preview"
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <span className="grid size-16 shrink-0 place-items-center rounded-full bg-lime/20 text-green-900"><Upload size={19} aria-hidden="true" /></span>
                    )}
                    <input ref={profilePictureInputRef} className={fileInputClassName} id="profile-picture" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleProfilePictureChange} />
                  </div>
                  {profilePreviewUrl && (
                    <button className="self-start text-[9px] font-semibold text-red-700 hover:underline" type="button" onClick={removeSelectedProfilePicture}>
                      Remove selected photo
                    </button>
                  )}
                  <input type="hidden" {...register("profilePictureSelected")} />
                  <p className="text-[9px] text-stone-500">JPG, PNG, or WebP up to 2 MB. This photo appears on your public profile.</p>
                  {errors.profilePictureSelected && <span className="text-[9px] text-red-700">{errors.profilePictureSelected.message}</span>}
                </div>

                <fieldset className="border-0 p-0">
                  <legend className="mb-2 text-[10px] font-bold text-stone-700">
                    Video links <span className="ml-1 text-[8px] font-semibold tracking-wide text-stone-400">OPTIONAL</span>
                  </legend>
                  <div className="space-y-2">
                    {videoLinkFields.map((field, index) => (
                      <div className="flex items-center gap-2" key={field.id}>
                        <label className="sr-only" htmlFor={`video-link-${index}`}>Video link {index + 1}</label>
                        <input className={inputClassName} id={`video-link-${index}`} type="url" placeholder="https://video-link" aria-invalid={Boolean(errors.videoLinks?.[index]?.url)} {...register(`videoLinks.${index}.url`)} />
                        {videoLinkFields.length > 1 && (
                          <button className="grid size-9 shrink-0 place-items-center rounded border border-stone-200 text-stone-500 transition hover:border-red-300 hover:text-red-700" type="button" aria-label={`Remove video link ${index + 1}`} onClick={() => removeVideoLink(index)}>
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        )}
                        {errors.videoLinks?.[index]?.url && <span className="text-[9px] text-red-700">{errors.videoLinks[index]?.url?.message}</span>}
                      </div>
                    ))}
                  </div>
                  <button className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-green-900 hover:underline" type="button" onClick={() => appendVideoLink({ url: "" })}>
                    <Plus size={14} aria-hidden="true" /> Add another video link
                  </button>
                </fieldset>
              </div>
            </div>
          )}

          {!isOAuthCompletion && (
            <>
              <label className="mt-4 flex items-start gap-2.5 text-[10px] leading-5 text-stone-500">
                <input className={`${formCheckboxClassName} mt-1`} type="checkbox" {...register("terms")} />
                <span>I agree to the Influ Market terms and understand my account and profile details will be saved.</span>
              </label>
              {errors.terms && <p className="mt-1 text-[9px] text-red-700">{errors.terms.message}</p>}
            </>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 max-sm:flex-col max-sm:items-stretch">
            <button className="inline-flex min-h-[45px] items-center justify-center gap-2 rounded-md bg-[#14231a] px-5 text-xs font-bold text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={isSubmitting || isSavingProfile}>
              {isSubmitting || isSavingProfile
                ? "Saving profile..."
                : isOAuthCompletion
                  ? "Save profile and continue"
                  : isInfluencer
                    ? "Create creator account"
                    : "Create hiring account"}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
            {!isOAuthCompletion && (
              <Link className="text-[10px] font-semibold text-green-900 underline underline-offset-4" href={`/login/${role}`}>
                Already have an account? Log in
              </Link>
            )}
          </div>
          {!isOAuthCompletion && (
            <>
              <div className="mt-5 flex items-center gap-3" aria-hidden="true">
                <span className="h-px flex-1 bg-stone-200" />
                <span className="text-[8px] font-bold tracking-[1px] text-stone-400">OR</span>
                <span className="h-px flex-1 bg-stone-200" />
              </div>
              <button
                className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-lg border border-stone-300 bg-white px-4 text-[11px] font-bold text-ink transition hover:border-green-700 hover:bg-[#f8faf5] disabled:cursor-not-allowed disabled:opacity-60"
                type="button"
                disabled={isOAuthSubmitting}
                onClick={() => void signUpWithGoogle()}
              >
                <span className="grid size-5 place-items-center rounded-full border border-stone-200 text-[11px] font-bold text-blue-700" aria-hidden="true">G</span>
                {isOAuthSubmitting ? "Connecting to Google..." : "Continue with Google"}
              </button>
            </>
          )}
          {notice && (
            <div className="mt-4 rounded border border-lime-strong bg-lime/15 px-3 py-2.5 text-[10px] leading-5 text-green-900" role="status">
              <p>{notice}</p>
              {pendingProfile && !isSavingProfile && (
                <button className="mt-2 font-bold underline underline-offset-4" type="button" onClick={() => void saveProfile(pendingProfile)}>
                  Retry saving profile
                </button>
              )}
            </div>
          )}
        </form>
      </section>
    </AuthShell>
  );
}
