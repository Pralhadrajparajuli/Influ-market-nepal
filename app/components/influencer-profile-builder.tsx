"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { ArrowRight, Eye, UserRound } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import {
  CREATOR_PROFILE_STORAGE_KEY,
  creatorPlatforms,
  demoCreatorProfile,
  isCreatorProfile,
  type CreatorPlatform,
  type CreatorProfile,
} from "./creator-profile-data";

const socialAccountSchema = z.object({
  platform: z.enum(creatorPlatforms),
  handle: z.string().max(80, "Keep handles under 80 characters."),
  followers: z.string().max(40, "Keep metric values under 40 characters."),
  engagement: z.string().max(20, "Keep metric values under 20 characters."),
  averageViews: z.string().max(40, "Keep metric values under 40 characters."),
  averageLikes: z.string().max(40, "Keep metric values under 40 characters."),
  profileUrl: z.string().url("Enter a valid profile URL.").or(z.literal("")),
});

const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Enter your display name.").max(80, "Name must be 80 characters or fewer."),
  username: z.string().trim().min(1, "Enter your Influ Market username.").max(40, "Username must be 40 characters or fewer."),
  location: z.string().trim().min(1, "Enter your location.").max(100, "Location must be 100 characters or fewer."),
  contactEmail: z.string().trim().email("Enter a valid contact email."),
  showContactEmail: z.boolean(),
  bio: z.string().trim().min(1, "Add a short bio.").max(500, "Bio must be 500 characters or fewer."),
  contentCategory: z.string().trim().min(1, "Enter your content category.").max(80, "Category must be 80 characters or fewer."),
  profilePicture: z.string().max(1_500_000, "Choose an image smaller than 1 MB."),
  socialAccounts: z.array(socialAccountSchema).min(1, "Select at least one social platform."),
});

const emptyProfile: CreatorProfile = {
  displayName: "",
  username: "",
  location: "",
  contactEmail: "",
  showContactEmail: false,
  bio: "",
  contentCategory: "",
  profilePicture: "",
  socialAccounts: [],
};

export default function InfluencerProfileBuilder() {
  const [isEditMode, setIsEditMode] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [profilePath, setProfilePath] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CreatorProfile>({
    resolver: zodResolver(profileSchema),
    defaultValues: emptyProfile,
  });
  const { fields, append, remove } = useFieldArray({ control, name: "socialAccounts" });
  const socialAccounts = watch("socialAccounts");
  const profilePicture = watch("profilePicture");
  const inputClassName =
    "min-h-11 w-full rounded border border-stone-300 bg-white px-3 text-[11px] text-ink placeholder:text-stone-400 focus:border-[#91aa52] focus:outline-none focus:ring-4 focus:ring-lime/20";

  useEffect(() => {
    const editing = new URLSearchParams(window.location.search).get("edit") === "1";
    setIsEditMode(editing);

    if (editing) {
      try {
        const savedProfile = window.localStorage.getItem(CREATOR_PROFILE_STORAGE_KEY);
        if (savedProfile) {
          const parsedProfile: unknown = JSON.parse(savedProfile);
          if (isCreatorProfile(parsedProfile)) {
            reset(parsedProfile);
          } else {
            setNotice("The saved profile data could not be read. You can replace it by saving this form.");
            reset(demoCreatorProfile);
          }
        } else {
          reset(demoCreatorProfile);
        }
      } catch {
        setNotice("Browser storage is unavailable. Changes may not be saved on this device.");
        reset(demoCreatorProfile);
      }
    }

    setIsReady(true);
  }, [reset]);

  function togglePlatform(platform: CreatorPlatform) {
    const index = socialAccounts.findIndex((account) => account.platform === platform);
    if (index >= 0) {
      remove(index);
    } else {
      append({
        platform,
        handle: "",
        followers: "",
        engagement: "",
        averageViews: "",
        averageLikes: "",
        profileUrl: "",
      });
    }
    setProfilePath(null);
  }

  function handleProfilePictureChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setNotice("Choose an image file for your profile picture.");
      event.currentTarget.value = "";
      return;
    }
    if (file.size > 1_000_000) {
      setNotice("Choose an image smaller than 1 MB for this local preview.");
      event.currentTarget.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setNotice("The selected image could not be previewed. Try another image.");
        return;
      }
      setValue("profilePicture", reader.result, { shouldValidate: true, shouldDirty: true });
      setNotice("");
    };
    reader.onerror = () => setNotice("The selected image could not be read. Try another image.");
    reader.readAsDataURL(file);
  }

  function onSubmit(values: CreatorProfile) {
    const username = values.username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!username) {
      setError("username", { message: "Use at least one letter or number in your username." });
      return;
    }

    const updatedProfile = { ...values, username };
    try {
      window.localStorage.setItem(CREATOR_PROFILE_STORAGE_KEY, JSON.stringify(updatedProfile));
    } catch {
      setNotice("Your browser could not save this profile. Check available local storage and try again.");
      return;
    }

    setProfilePath(`/influencers/${encodeURIComponent(username)}`);
    setNotice("Profile saved on this device only. It is not uploaded or synced to other devices.");
  }

  if (!isReady) {
    return <p className="py-12 text-center text-[11px] text-stone-500" role="status">Loading your profile form…</p>;
  }

  return (
    <section className="mx-auto w-full max-w-[860px]" aria-labelledby="profile-setup-title">
      <header className="mx-auto mb-7 max-w-[620px] text-center">
        <span className="text-[9px] font-bold tracking-[1.8px] text-green-800">
          {isEditMode ? "YOUR CREATOR PROFILE" : "STEP 2 · YOUR PUBLIC PROFILE"}
        </span>
        <h1 id="profile-setup-title" className="mb-3 mt-3 font-display text-[clamp(32px,5vw,46px)] font-semibold leading-tight tracking-[-2px] text-ink">
          {isEditMode ? "Edit your profile." : "Make your profile feel like you."}
        </h1>
        <p className="text-[12px] leading-7 text-stone-500">
          Update the details brands see when they discover your creator profile.
        </p>
      </header>

      <form className="space-y-6 rounded-md border border-stone-200 bg-white p-5 shadow-[0_14px_40px_rgba(38,42,32,.04)] sm:p-7" noValidate onSubmit={handleSubmit(onSubmit)}>
        <fieldset className="grid gap-4 border-0 p-0 sm:grid-cols-2">
          <legend className="sr-only">Public profile details</legend>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] font-bold text-stone-700" htmlFor="public-name">Display name</label>
            <input className={inputClassName} id="public-name" autoComplete="name" placeholder="Your name" aria-invalid={Boolean(errors.displayName)} aria-describedby={errors.displayName ? "public-name-error" : undefined} {...register("displayName")} />
            {errors.displayName && <span className="text-[9px] text-red-700" id="public-name-error">{errors.displayName.message}</span>}
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] font-bold text-stone-700" htmlFor="public-username">Influ Market username</label>
            <input className={inputClassName} id="public-username" placeholder="your-username" aria-invalid={Boolean(errors.username)} aria-describedby={errors.username ? "public-username-error" : "username-help"} {...register("username")} />
            <span className="text-[9px] text-stone-500" id={errors.username ? "public-username-error" : "username-help"}>{errors.username?.message ?? "Used in your public profile address."}</span>
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] font-bold text-stone-700" htmlFor="public-location">Location</label>
            <input className={inputClassName} id="public-location" autoComplete="address-level2" placeholder="City, country" aria-invalid={Boolean(errors.location)} aria-describedby={errors.location ? "public-location-error" : undefined} {...register("location")} />
            {errors.location && <span className="text-[9px] text-red-700" id="public-location-error">{errors.location.message}</span>}
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] font-bold text-stone-700" htmlFor="contact-email">Collaboration contact email</label>
            <input className={inputClassName} id="contact-email" type="email" autoComplete="email" placeholder="collaborations@example.com" aria-invalid={Boolean(errors.contactEmail)} aria-describedby={errors.contactEmail ? "contact-email-error" : undefined} {...register("contactEmail")} />
            {errors.contactEmail && <span className="text-[9px] text-red-700" id="contact-email-error">{errors.contactEmail.message}</span>}
          </div>
          <div className="flex flex-col gap-2">
            <label className="text-[10px] font-bold text-stone-700" htmlFor="profile-content-category">Content category</label>
            <input className={inputClassName} id="profile-content-category" placeholder="e.g. Wellness & lifestyle" aria-invalid={Boolean(errors.contentCategory)} aria-describedby={errors.contentCategory ? "profile-content-category-error" : undefined} {...register("contentCategory")} />
            {errors.contentCategory && <span className="text-[9px] text-red-700" id="profile-content-category-error">{errors.contentCategory.message}</span>}
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <label className="text-[10px] font-bold text-stone-700" htmlFor="profile-bio">Bio</label>
            <textarea className={`${inputClassName} min-h-28 resize-y py-3`} id="profile-bio" maxLength={500} placeholder="Tell brands what you create and what makes your community special." aria-invalid={Boolean(errors.bio)} aria-describedby={errors.bio ? "profile-bio-error" : undefined} {...register("bio")} />
            {errors.bio && <span className="text-[9px] text-red-700" id="profile-bio-error">{errors.bio.message}</span>}
          </div>
          <label className="flex items-start gap-2.5 text-[10px] leading-5 text-stone-500 sm:col-span-2">
            <input className="mt-1 accent-green-800" type="checkbox" {...register("showContactEmail")} />
            <span>Show this collaboration email on my public profile. Uncheck to keep it private.</span>
          </label>
        </fieldset>

        <fieldset className="border-0 border-t border-stone-200 p-0 pt-5">
          <legend className="text-[11px] font-bold text-stone-700">Social accounts and metrics</legend>
          <p className="mb-3 mt-1 text-[10px] leading-5 text-stone-500">
            Edit the platform handles and metrics shown on your profile. Values are manual preview data.
          </p>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {creatorPlatforms.map((platform) => {
              const isSelected = socialAccounts.some((account) => account.platform === platform);
              return (
                <label key={platform} className={`flex min-h-[42px] cursor-pointer items-center gap-2 rounded border px-3 text-[10px] font-semibold ${isSelected ? "border-green-700 bg-lime/20 text-green-950" : "border-stone-200 bg-stone-50 text-stone-600"}`}>
                  <input className="accent-green-800" type="checkbox" checked={isSelected} onChange={() => togglePlatform(platform)} />
                  {platform}
                </label>
              );
            })}
          </div>

          {errors.socialAccounts?.root?.message && <p className="mb-3 text-[9px] text-red-700" role="alert">{errors.socialAccounts.root.message}</p>}
          <div className="space-y-3">
            {fields.map((account, index) => (
              <fieldset key={account.id} className="rounded border border-stone-200 bg-stone-50 p-4">
                <legend className="px-1 text-[10px] font-bold text-stone-700">{account.platform} metrics</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="flex flex-col gap-2">
                    <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-handle`}>Username / handle</label>
                    <input className={inputClassName} id={`${account.platform}-handle`} placeholder="@yourhandle" {...register(`socialAccounts.${index}.handle`)} />
                    {errors.socialAccounts?.[index]?.handle && <span className="text-[9px] text-red-700">{errors.socialAccounts[index]?.handle?.message}</span>}
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-followers`}>Followers / subscribers</label>
                    <input className={inputClassName} id={`${account.platform}-followers`} inputMode="numeric" placeholder="e.g. 25,000" {...register(`socialAccounts.${index}.followers`)} />
                    {errors.socialAccounts?.[index]?.followers && <span className="text-[9px] text-red-700">{errors.socialAccounts[index]?.followers?.message}</span>}
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-views`}>Average views</label>
                    <input className={inputClassName} id={`${account.platform}-views`} inputMode="numeric" placeholder="e.g. 8,500" {...register(`socialAccounts.${index}.averageViews`)} />
                    {errors.socialAccounts?.[index]?.averageViews && <span className="text-[9px] text-red-700">{errors.socialAccounts[index]?.averageViews?.message}</span>}
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-likes`}>Average likes</label>
                    <input className={inputClassName} id={`${account.platform}-likes`} inputMode="numeric" placeholder="e.g. 1,200" {...register(`socialAccounts.${index}.averageLikes`)} />
                    {errors.socialAccounts?.[index]?.averageLikes && <span className="text-[9px] text-red-700">{errors.socialAccounts[index]?.averageLikes?.message}</span>}
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-engagement`}>Engagement rate</label>
                    <input className={inputClassName} id={`${account.platform}-engagement`} inputMode="decimal" placeholder="e.g. 4.2%" {...register(`socialAccounts.${index}.engagement`)} />
                    {errors.socialAccounts?.[index]?.engagement && <span className="text-[9px] text-red-700">{errors.socialAccounts[index]?.engagement?.message}</span>}
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-profile-link`}>Public profile URL</label>
                    <input className={inputClassName} id={`${account.platform}-profile-link`} type="url" placeholder="https://" {...register(`socialAccounts.${index}.profileUrl`)} />
                    {errors.socialAccounts?.[index]?.profileUrl && <span className="text-[9px] text-red-700">{errors.socialAccounts[index]?.profileUrl?.message}</span>}
                  </div>
                </div>
              </fieldset>
            ))}
          </div>
        </fieldset>

        <fieldset className="border-0 border-t border-stone-200 p-0 pt-5">
          <legend className="text-[11px] font-bold text-stone-700">Profile picture</legend>
          <label className="mt-2 flex cursor-pointer items-center gap-3 rounded border border-dashed border-stone-300 bg-stone-50 p-4 text-[10px] text-stone-600 hover:border-stone-400">
            {profilePicture ? (
              <span className="size-12 shrink-0 rounded-full bg-cover bg-center" role="img" aria-label="Current profile picture preview" style={{ backgroundImage: `url("${profilePicture}")` }} />
            ) : (
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-lime/20 text-green-900">
                <UserRound size={17} aria-hidden="true" />
              </span>
            )}
            <span><strong className="block text-stone-700">Choose a profile photo</strong><span>JPG, PNG, or WebP · up to 1 MB</span></span>
            <input className="sr-only" type="file" name="profilePicture" accept="image/*" onChange={handleProfilePictureChange} />
          </label>
        </fieldset>

        <div>
          <button className="inline-flex min-h-[45px] items-center justify-center gap-2 rounded-sm bg-ink px-5 text-xs font-bold text-white transition hover:bg-neutral-700" type="submit">
            {isEditMode ? "Save profile changes" : "Create profile preview"} <ArrowRight size={15} aria-hidden="true" />
          </button>
          {notice && <p className="mt-4 rounded border border-lime-strong bg-lime/15 px-3 py-2.5 text-[10px] leading-5 text-green-900" role="status">{notice}</p>}
          {profilePath && (
            <Link className="mt-4 inline-flex items-center gap-2 text-[10px] font-bold text-green-900 underline underline-offset-4" href={profilePath}>
              <Eye size={14} aria-hidden="true" /> View updated public profile
            </Link>
          )}
        </div>
      </form>
    </section>
  );
}
