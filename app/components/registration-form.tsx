"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Plus, Trash2, Upload } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";
import type { AccountRole } from "./account-types";
import AuthShell from "./auth-shell";

const socialPlatforms = ["YouTube", "Facebook", "Instagram", "TikTok"] as const;
type SocialPlatform = (typeof socialPlatforms)[number];

const socialProfileSchema = z.object({
  platform: z.enum(socialPlatforms),
  handle: z.string().trim().min(1, "Enter your username or handle."),
  url: z.string().url("Enter a valid profile URL."),
});

const registrationBaseSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Name must be 100 characters or fewer."),
  username: z.string().trim(),
  company: z.string().trim(),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string(),
  location: z.string().trim().min(1, "Enter your location.").max(100, "Location must be 100 characters or fewer."),
  category: z.string(),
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
    if (!isOAuthCompletion && values.password.length < 8) {
      context.addIssue({ code: "custom", path: ["password"], message: "Password must be at least 8 characters." });
    }

    if (!values.terms) {
      context.addIssue({ code: "custom", path: ["terms"], message: "Accept the terms to continue." });
    }

    if (isInfluencer) {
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
      if (values.socialProfiles.length === 0) {
        context.addIssue({ code: "custom", path: ["socialProfiles"], message: "Choose at least one social platform." });
      }
      if (!values.profilePictureSelected) {
        context.addIssue({ code: "custom", path: ["profilePictureSelected"], message: "Choose a profile picture." });
      }
    } else {
      if (!values.company) {
        context.addIssue({
          code: "custom",
          path: ["company"],
          message: role === "brand" ? "Enter your brand or company name." : "Enter your firm or investment name.",
        });
      }
      if (!values.industry) {
        context.addIssue({ code: "custom", path: ["industry"], message: "Choose your industry." });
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
      socialProfiles: z.infer<typeof socialProfileSchema>[];
      videoLinks: string[];
    }
  | {
      role: "brand";
      companyName: string;
      industry: string;
      location: string;
      website?: string;
    };

type RegistrationFormProps = {
  role: AccountRole;
};

export default function RegistrationForm({ role }: RegistrationFormProps) {
  const [notice, setNotice] = useState("");
  const [pendingProfile, setPendingProfile] = useState<ProfilePayload | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isOAuthSubmitting, setIsOAuthSubmitting] = useState(false);
  const [isOAuthCompletion, setIsOAuthCompletion] = useState(false);
  const [isCheckingOAuthSession, setIsCheckingOAuthSession] = useState(false);
  const [profilePicture, setProfilePicture] = useState<File | null>(null);
  const [profilePreviewUrl, setProfilePreviewUrl] = useState<string | null>(null);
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
  const inputClassName =
    "min-h-11 w-full rounded border border-stone-300 bg-white px-3 text-[11px] text-ink placeholder:text-stone-400 focus:border-[#91aa52] focus:outline-none focus:ring-4 focus:ring-lime/20";

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("complete") !== "profile") return;

    setIsOAuthCompletion(true);
    setIsCheckingOAuthSession(true);
    void authClient.getSession()
      .then(({ data, error }) => {
        if (error || !data?.user) {
          window.location.replace(`/login/${role}`);
          return;
        }
        if (data.user.role !== role) {
          window.location.replace(data.user.role === "influencer" ? "/influencer/profile" : "/brand/dashboard");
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
  }, [role, setValue]);

  useEffect(() => {
    if (!profilePicture) {
      setProfilePreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(profilePicture);
    setProfilePreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [profilePicture]);

  function togglePlatform(platform: SocialPlatform) {
    const index = selectedPlatforms.findIndex((selected) => selected.platform === platform);
    if (index >= 0) {
      removeSocialProfile(index);
    } else {
      appendSocialProfile({ platform, handle: "", url: "" });
    }
    setNotice("");
  }

  function handleProfilePictureChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0] ?? null;
    if (file && !file.type.startsWith("image/")) {
      event.currentTarget.value = "";
      setProfilePicture(null);
      setValue("profilePictureSelected", false, { shouldValidate: true });
      setNotice("Choose an image file for your profile picture.");
      return;
    }

    setProfilePicture(file);
    setValue("profilePictureSelected", Boolean(file), { shouldValidate: true });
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

      setPendingProfile(null);
      window.location.assign(isInfluencer ? "/influencer/profile" : "/brand/dashboard");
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
      if (!isOAuthCompletion) {
        const { error: signUpError } = await authClient.signUp.email({
          name: values.name,
          email: values.email,
          password: values.password,
          role,
        });

        if (signUpError) {
          setNotice(signUpError.message || "Unable to create your account. Please check your details and try again.");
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
            socialProfiles: values.socialProfiles,
            videoLinks: values.videoLinks.map(({ url }) => url).filter(Boolean),
          } satisfies ProfilePayload)
        : ({
            role,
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
    if (!watch("terms")) {
      setNotice("Accept the terms before continuing with Google.");
      return;
    }

    setIsOAuthSubmitting(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: isInfluencer ? "/influencer/profile" : "/brand/dashboard",
        newUserCallbackURL: `/register/${role}?complete=profile`,
        errorCallbackURL: `/register/${role}`,
        requestSignUp: true,
        additionalData: { role },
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
          <span className="text-[9px] font-bold tracking-[1.8px] text-green-800">
            {isOAuthCompletion
              ? isInfluencer ? "COMPLETE YOUR CREATOR PROFILE" : "COMPLETE YOUR HIRING PROFILE"
              : isInfluencer ? "CREATOR REGISTRATION" : "BRAND & HIRING REGISTRATION"}
          </span>
          <h1 id="registration-title" className="mb-3 mt-3 font-display text-[clamp(32px,5vw,45px)] font-semibold leading-tight tracking-[-2px] text-ink">
            {isOAuthCompletion
              ? "A few more details and your account will be ready."
              : isInfluencer
                ? "Make room for your next big thing."
                : "Meet the creators behind your next big thing."}
          </h1>
          <p className="mx-auto max-w-[470px] text-[12px] leading-7 text-stone-500">
            {isOAuthCompletion
              ? "Your Google account is connected. Complete these profile details to continue."
              : isInfluencer
                ? "Build your profile and help the right brands discover what makes you different."
                : "Tell us about your brand, agency, or hiring team and find creators who can bring your ideas to life."}
          </p>
        </header>

        {isOAuthCompletion && (
          <p className="mb-4 rounded border border-lime-strong bg-lime/15 px-4 py-3 text-[10px] leading-5 text-green-950" role="status">
            Signed in with Google. Your name and email are filled from your Google account; you can update your name before continuing.
          </p>
        )}

        <form className="rounded-md border border-stone-200 bg-white p-5 shadow-[0_14px_40px_rgba(38,42,32,.04)] sm:p-7" noValidate onSubmit={handleSubmit(onSubmit)}>
          <fieldset className="grid gap-4 border-0 p-0 sm:grid-cols-2">
            <legend className="sr-only">Account details</legend>
            <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-stone-700" htmlFor="full-name">{isInfluencer ? "Your name" : "Contact name"}</label>
              <input className={inputClassName} id="full-name" autoComplete="name" placeholder="e.g. Alex Morgan" aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? "full-name-error" : undefined} {...register("name")} />
              {errors.name && <span className="text-[9px] text-red-700" id="full-name-error">{errors.name.message}</span>}
            </div>
            {!isInfluencer && (
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-stone-700" htmlFor="company-name">Brand, agency, or hiring team</label>
                <input className={inputClassName} id="company-name" autoComplete="organization" placeholder="e.g. Sunday Studio" aria-invalid={Boolean(errors.company)} aria-describedby={errors.company ? "company-name-error" : undefined} {...register("company")} />
                {errors.company && <span className="text-[9px] text-red-700" id="company-name-error">{errors.company.message}</span>}
              </div>
            )}
            {isInfluencer && (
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
            {!isOAuthCompletion && <div className="flex flex-col gap-2">
              <label className="text-[10px] font-bold text-stone-700" htmlFor="password">Create a password</label>
              <input className={inputClassName} id="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : undefined} {...register("password")} />
              {errors.password && <span className="text-[9px] text-red-700" id="password-error">{errors.password.message}</span>}
            </div>}
            {isInfluencer ? (
              <>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="category">Main content category</label>
                  <select className={inputClassName} id="category" aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? "category-error" : undefined} {...register("category")}>
                    <option value="">Choose your content category</option>
                    <option>Beauty & fashion</option>
                    <option>Food & lifestyle</option>
                    <option>Fitness & wellness</option>
                    <option>Travel</option>
                    <option>Technology</option>
                    <option>Other</option>
                  </select>
                  {errors.category && <span className="text-[9px] text-red-700" id="category-error">{errors.category.message}</span>}
                </div>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="location">Location</label>
                  <input className={inputClassName} id="location" autoComplete="address-level2" placeholder="City, country" aria-invalid={Boolean(errors.location)} aria-describedby={errors.location ? "location-error" : undefined} {...register("location")} />
                  {errors.location && <span className="text-[9px] text-red-700" id="location-error">{errors.location.message}</span>}
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-stone-700" htmlFor="industry">Industry</label>
                  <select className={inputClassName} id="industry" aria-invalid={Boolean(errors.industry)} aria-describedby={errors.industry ? "industry-error" : undefined} {...register("industry")}>
                    <option value="">Select your industry</option>
                    <option>Beauty & fashion</option>
                    <option>Food & beverage</option>
                    <option>Health & wellness</option>
                    <option>Travel & hospitality</option>
                    <option>Technology</option>
                    <option>Other</option>
                  </select>
                  {errors.industry && <span className="text-[9px] text-red-700" id="industry-error">{errors.industry.message}</span>}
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

          {isInfluencer && (
            <div className="mt-6 space-y-6">
              <fieldset className="border-0 p-0" aria-describedby="platform-help">
                <legend className="text-[11px] font-bold text-stone-700">Platforms you use</legend>
                <p id="platform-help" className="mb-3 mt-1 text-[10px] text-stone-500">Choose every platform where you share content.</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {socialPlatforms.map((platform) => {
                    const isSelected = selectedPlatforms.some((selected) => selected.platform === platform);
                    return (
                      <label key={platform} className={`flex min-h-[46px] cursor-pointer items-center gap-2 rounded border px-3 text-[10px] font-semibold transition ${isSelected ? "border-green-700 bg-lime/20 text-green-950" : "border-stone-200 bg-stone-50 text-stone-600 hover:border-stone-400"}`}>
                        <input className="accent-green-800" type="checkbox" checked={isSelected} onChange={() => togglePlatform(platform)} />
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
                        <label className="text-[10px] font-semibold text-stone-600" htmlFor={`social-${index}-handle`}>Username / handle</label>
                        <input className={inputClassName} id={`social-${index}-handle`} placeholder="@yourhandle" aria-invalid={Boolean(errors.socialProfiles?.[index]?.handle)} {...register(`socialProfiles.${index}.handle`)} />
                        {errors.socialProfiles?.[index]?.handle && <span className="text-[9px] text-red-700">{errors.socialProfiles[index]?.handle?.message}</span>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-[10px] font-semibold text-stone-600" htmlFor={`social-${index}-url`}>Profile link</label>
                        <input className={inputClassName} id={`social-${index}-url`} type="url" placeholder="https://" aria-invalid={Boolean(errors.socialProfiles?.[index]?.url)} {...register(`socialProfiles.${index}.url`)} />
                        {errors.socialProfiles?.[index]?.url && <span className="text-[9px] text-red-700">{errors.socialProfiles[index]?.url?.message}</span>}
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
                      <div className="size-16 shrink-0 rounded-full bg-cover bg-center" role="img" aria-label="Selected profile picture preview" style={{ backgroundImage: `url("${profilePreviewUrl}")` }} />
                    ) : (
                      <span className="grid size-16 shrink-0 place-items-center rounded-full bg-lime/20 text-green-900"><Upload size={19} aria-hidden="true" /></span>
                    )}
                    <input className="min-w-0 text-[10px] text-stone-600 file:mr-2 file:rounded-sm file:border-0 file:bg-ink file:px-3 file:py-2 file:text-[9px] file:font-semibold file:text-white" id="profile-picture" type="file" accept="image/*" onChange={handleProfilePictureChange} />
                  </div>
                  <input type="hidden" {...register("profilePictureSelected")} />
                  <p className="text-[9px] text-stone-500">Choose an image for your public creator profile.</p>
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

          <label className="mt-4 flex items-start gap-2.5 text-[10px] leading-5 text-stone-500">
            <input className="mt-1 accent-green-800" type="checkbox" {...register("terms")} />
            <span>I agree to the Influ Market terms and understand my account and profile details will be saved.</span>
          </label>
          {errors.terms && <p className="mt-1 text-[9px] text-red-700">{errors.terms.message}</p>}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 max-sm:flex-col max-sm:items-stretch">
            <button className="inline-flex min-h-[45px] items-center justify-center gap-2 rounded-sm bg-ink px-5 text-xs font-bold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={isSubmitting || isSavingProfile}>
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
                className="mt-5 flex min-h-[45px] w-full items-center justify-center gap-3 rounded-sm border border-stone-300 bg-white px-4 text-[11px] font-bold text-ink transition hover:border-stone-500 disabled:cursor-not-allowed disabled:opacity-60"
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
