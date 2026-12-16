"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { ArrowRight, Trash2, UserRound } from "lucide-react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { authClient } from "@/lib/auth-client";
import {
  buildStoredSocialMetrics,
  calculateEngagementRate,
  formatMetricPercent,
  getEngagementMetricLabel,
  getEngagementRating,
  getFollowerMetricLabel,
  parseMetricNumber,
} from "@/lib/social-metrics";
import SocialPlatformLogo from "./social-platform-logo";
import { formCheckboxClassName, formControlClassName } from "./tailwind-classes";
import {
  CREATOR_PROFILE_STORAGE_KEY,
  creatorContentCategories,
  creatorPlatforms,
  isCreatorProfile,
  PENDING_CREATOR_OAUTH_DRAFT_KEY,
  type CreatorPlatform,
  type CreatorProfile,
} from "./creator-profile-data";

const socialMetricsSchema = z.object({
  followerCount: z.number().min(0, "Enter a non-negative number.").nullable().optional(),
  averageViews: z.number().min(0, "Enter a non-negative number.").nullable().optional(),
  averageLikes: z.number().min(0, "Enter a non-negative number.").nullable().optional(),
  engagementRate: z.number().min(0).nullable().optional(),
});

const socialAccountSchema = z.object({
  platform: z.enum(creatorPlatforms),
  handle: z.string().trim().max(80, "Keep names under 80 characters."),
  profileUrl: z.string().url("Enter a valid profile URL.").or(z.literal("")),
  isConnected: z.boolean().optional(),
  isVisible: z.boolean().optional(),
  metrics: socialMetricsSchema.optional(),
});

const profileSchema = z.object({
  displayName: z.string().trim().min(1, "Enter your display name.").max(80, "Name must be 80 characters or fewer."),
  username: z.string().trim().min(3, "Username must be at least 3 characters.").max(40, "Username must be 40 characters or fewer."),
  location: z.string().trim().min(1, "Enter your location.").max(100, "Location must be 100 characters or fewer."),
  contactEmail: z.string().trim().email("Enter a valid contact email."),
  showContactEmail: z.boolean(),
  bio: z.string().trim().min(1, "Add a short bio.").max(500, "Bio must be 500 characters or fewer."),
  contentCategory: z.string().trim().min(1, "Enter your content category.").max(80, "Category must be 80 characters or fewer."),
  profilePicture: z.string().max(2_800_000, "Choose an image up to 2 MB."),
  socialAccounts: z.array(socialAccountSchema),
  videoLinks: z.array(z.string().url()).max(20).optional(),
});

const savedProfileResponseSchema = z.object({
  profile: profileSchema.extend({
    termsAccepted: z.boolean(),
    isPublic: z.boolean(),
  }),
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

function getMatchingCreatorDraftPhoto(candidate: unknown, accountProfile: CreatorProfile) {
  if (!isCreatorProfile(candidate)) return null;
  const sameUsername = candidate.username.toLowerCase() === accountProfile.username.toLowerCase();
  const sameEmail = candidate.contactEmail.toLowerCase() === accountProfile.contactEmail.toLowerCase();
  const photo = candidate.profilePicture;
  if (
    (!sameUsername && !sameEmail) ||
    photo.length > 2_800_000 ||
    !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)
  ) {
    return null;
  }
  return photo;
}

export default function InfluencerProfileBuilder() {
  const [isEditMode, setIsEditMode] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isOAuthCompletion, setIsOAuthCompletion] = useState(false);
  const [isAccountProfile, setIsAccountProfile] = useState(false);
  const [isCreateAccountProfile, setIsCreateAccountProfile] = useState(false);
  const [hasAcceptedTerms, setHasAcceptedTerms] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [fetchingMetricsFor, setFetchingMetricsFor] = useState<string | null>(null);
  const [youtubeFetchNotice, setYoutubeFetchNotice] = useState<{
    message: string;
    tone: "error" | "success";
  } | null>(null);
  const [shouldRemoveProfilePicture, setShouldRemoveProfilePicture] = useState(false);
  const profilePictureInputRef = useRef<HTMLInputElement>(null);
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
  const inputClassName = formControlClassName;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const editing = params.get("edit") === "1";
    const creating = params.get("create") === "1";
    const oauthCompletion = params.get("complete") === "profile";
    const savePendingPhoto = params.get("savePendingPhoto") === "1";
    const youtubeStatus = params.get("youtube");
    const youtubeNotices: Record<string, string> = {
      connected: "YouTube is connected. Your channel username and link are filled in; you can now fetch metrics.",
      no_channel: "The Google account you authorized doesn’t have a YouTube channel to connect.",
      cancelled: "YouTube connection was cancelled.",
      state_expired: "The YouTube connection expired. Please try again.",
      profile_required: "Save your creator profile before connecting YouTube.",
      reconnect: "Reconnect YouTube and grant offline access to keep metrics updated.",
      setup_required: "YouTube verification is not available yet. Please try again later.",
      failed: "We couldn’t verify the YouTube channel. Please try connecting again.",
    };
    if (youtubeStatus && youtubeNotices[youtubeStatus]) {
      setNotice(youtubeNotices[youtubeStatus]);
    }
    setIsEditMode(editing);
    setIsOAuthCompletion(oauthCompletion);
    setIsCreateAccountProfile(creating);

    if (creating) {
      void authClient.getSession()
        .then(({ data, error }) => {
          if (error || !data?.user) {
            window.location.replace("/login/influencer");
            return;
          }
          if (data.user.role === "ADMIN") {
            window.location.replace("/admin");
            return;
          }
          if (data.user.role !== "USER" || data.user.accountType !== "INFLUENCER") {
            window.location.replace("/brand/dashboard");
            return;
          }

          const usernameSuggestion = (data.user.name || data.user.email.split("@")[0])
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .slice(0, 30);
          const suggestedUsername = usernameSuggestion.length >= 3 ? usernameSuggestion : "creator";
          const accountProfile: CreatorProfile = {
            ...emptyProfile,
            displayName: data.user.name,
            username: suggestedUsername,
            contactEmail: data.user.email,
          };
          let candidate: unknown = null;
          try {
            const pendingDraft = window.sessionStorage.getItem(PENDING_CREATOR_OAUTH_DRAFT_KEY);
            const localDraft = window.localStorage.getItem(CREATOR_PROFILE_STORAGE_KEY);
            candidate = pendingDraft
              ? JSON.parse(pendingDraft)
              : localDraft
                ? JSON.parse(localDraft)
                : null;
          } catch (error) {
            console.error("Could not load a saved creator profile draft.", error);
          }

          if (isCreatorProfile(candidate)) {
            const matchesAccount =
              candidate.username.toLowerCase() === suggestedUsername.toLowerCase() ||
              candidate.contactEmail.toLowerCase() === data.user.email.toLowerCase();
            if (matchesAccount) {
              reset({
                ...candidate,
                displayName: data.user.name || candidate.displayName,
                username: candidate.username || suggestedUsername,
                contactEmail: candidate.contactEmail || data.user.email,
              });
              if (!candidate.profilePicture) {
                const photo = getMatchingCreatorDraftPhoto(candidate, accountProfile);
                if (photo) setValue("profilePicture", photo);
              }
            } else {
              reset(accountProfile);
            }
          } else {
            reset(accountProfile);
          }
          setIsAccountProfile(true);
        })
        .catch((error: unknown) => {
          console.error("Could not load the signed-in creator account.", error);
          setNotice("We couldn’t load your account details. Please sign in again.");
        })
        .finally(() => setIsReady(true));
      return;
    }

    if (oauthCompletion) {
      void authClient.getSession()
        .then(({ data, error }) => {
          if (error || !data?.user) {
            window.location.replace("/login/influencer");
            return;
          }
          if (data.user.role === "ADMIN") {
            window.location.replace("/admin");
            return;
          }
          if (data.user.role !== "USER" || data.user.accountType !== "INFLUENCER") {
            window.location.replace("/brand/dashboard");
            return;
          }

          const suggestedUsername = (data.user.name || data.user.email.split("@")[0])
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .slice(0, 30);
          setValue("displayName", data.user.name);
          setValue("username", suggestedUsername);
          setValue("contactEmail", data.user.email);
        })
        .catch((error: unknown) => {
          console.error("Could not load the signed-in creator account.", error);
          setNotice("We couldn’t load your Google account details. Please sign in again.");
        })
        .finally(() => setIsReady(true));
      return;
    }

    if (editing) {
      void fetch("/api/profiles", { cache: "no-store" })
        .then(async (response) => {
          const result: unknown = await response.json();
          if (response.status === 401) {
            window.location.replace("/login/influencer");
            return;
          }
          if (response.status === 404) {
            window.location.replace("/influencer/dashboard");
            return;
          }
          if (!response.ok) {
            const message =
              typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
                ? result.error
                : "Your account profile could not be loaded.";
            setNotice(message);
            return;
          }

          const parsed = savedProfileResponseSchema.safeParse(result);
          if (!parsed.success) {
            setNotice("Your saved account profile could not be read. Please try again.");
            return;
          }

          let accountProfile: CreatorProfile = parsed.data.profile;
          if (!accountProfile.profilePicture || savePendingPhoto) {
            let candidate: unknown = null;
            try {
              const pendingDraft = window.sessionStorage.getItem(PENDING_CREATOR_OAUTH_DRAFT_KEY);
              const localDraft = window.localStorage.getItem(CREATOR_PROFILE_STORAGE_KEY);
              candidate = pendingDraft
                ? JSON.parse(pendingDraft)
                : localDraft
                  ? JSON.parse(localDraft)
                  : null;
            } catch (error) {
              console.error("Could not load a pending creator photo draft.", error);
            }

            const photoDataUrl = getMatchingCreatorDraftPhoto(candidate, accountProfile);
            if (photoDataUrl) {
              accountProfile = { ...accountProfile, profilePicture: photoDataUrl };
              if (savePendingPhoto) {
                try {
                  const saveResponse = await fetch("/api/profiles", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      role: "influencer",
                      username: accountProfile.username,
                      displayName: accountProfile.displayName,
                      location: accountProfile.location,
                      contentCategory: accountProfile.contentCategory,
                      bio: accountProfile.bio,
                      contactEmail: accountProfile.contactEmail,
                      showContactEmail: accountProfile.showContactEmail,
                      profilePictureDataUrl: photoDataUrl,
                      socialProfiles: accountProfile.socialAccounts.map(({ platform, handle, profileUrl, metrics, isVisible }) => ({
                        platform,
                        handle,
                        url: profileUrl,
                        isVisible: isVisible ?? true,
                        ...(metrics
                          ? {
                              metrics: buildStoredSocialMetrics({
                                platform,
                                followerCount: metrics.followerCount,
                                averageViews: metrics.averageViews,
                                averageLikes: metrics.averageLikes,
                              }),
                            }
                          : {}),
                      })),
                      videoLinks: accountProfile.videoLinks ?? [],
                    }),
                  });
                  const saveResult: unknown = await saveResponse.json();
                  if (!saveResponse.ok) {
                    const message =
                      typeof saveResult === "object" && saveResult !== null && "error" in saveResult && typeof saveResult.error === "string"
                        ? saveResult.error
                        : "Your uploaded photo could not be saved to your creator account.";
                    setNotice(message);
                  } else {
                    window.sessionStorage.removeItem(PENDING_CREATOR_OAUTH_DRAFT_KEY);
                    window.location.replace("/influencer/dashboard");
                    return;
                  }
                } catch (error) {
                  console.error("Could not save the pending creator photo after Google sign-in.", error);
                  setNotice("We couldn’t save your photo after Google sign-in. Please save it again from this form.");
                }
              } else {
                setNotice("Found your unsaved photo on this device. Save changes to add it to your creator account.");
              }
            } else if (savePendingPhoto) {
              setNotice("The pending photo does not match this creator account. Choose your photo again to save it.");
            }
          }

          reset(accountProfile);
          setIsAccountProfile(true);
        })
        .catch((error: unknown) => {
          console.error("Could not load the saved creator account profile.", error);
          setNotice("Your account profile could not be loaded. Check your connection and try again.");
        })
        .finally(() => setIsReady(true));
      return;
    }

    setIsReady(true);
  }, [reset, setValue]);

  function togglePlatform(platform: CreatorPlatform) {
    const index = socialAccounts.findIndex((account) => account.platform === platform);
    if (index >= 0) {
      remove(index);
    } else {
      append({
        platform,
        handle: "",
        profileUrl: "",
        isConnected: false,
        isVisible: true,
        metrics: {
          followerCount: null,
          averageViews: null,
          averageLikes: null,
          engagementRate: null,
        },
      });
    }
  }

  async function fetchYoutubeMetrics(index: number, fieldId: string) {
    setFetchingMetricsFor(fieldId);
    setYoutubeFetchNotice(null);
    try {
      const response = await fetch("/api/youtube/metrics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const result: unknown = await response.json();
      const responseSchema = z.object({
        channel: z.object({
          handle: z.string(),
          profileUrl: z.string().url(),
        }),
        metrics: z.object({
          followerCount: z.number().nullable(),
          averageViews: z.number().nullable(),
          averageLikes: z.number().nullable(),
        }),
        error: z.string().optional(),
      });
      const parsed = responseSchema.safeParse(result);
      if (!response.ok || !parsed.success) {
        const errorMessage =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : "YouTube metrics could not be loaded. Check the channel link and try again.";
        setYoutubeFetchNotice({ message: errorMessage, tone: "error" });
        return;
      }

      setValue(`socialAccounts.${index}.handle`, parsed.data.channel.handle, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue(`socialAccounts.${index}.profileUrl`, parsed.data.channel.profileUrl, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue(`socialAccounts.${index}.metrics.followerCount`, parsed.data.metrics.followerCount, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue(`socialAccounts.${index}.metrics.averageViews`, parsed.data.metrics.averageViews, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue(`socialAccounts.${index}.metrics.averageLikes`, parsed.data.metrics.averageLikes, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setYoutubeFetchNotice({
        message: "Metrics were refreshed from your verified YouTube channel.",
        tone: "success",
      });
    } catch (error) {
      console.error("YouTube metrics request failed.", error);
      setYoutubeFetchNotice({
        message: "YouTube metrics could not be loaded. Check your connection and try again.",
        tone: "error",
      });
    } finally {
      setFetchingMetricsFor(null);
    }
  }

  function handleProfilePictureChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setNotice("Choose a JPG, PNG, or WebP image for your profile picture.");
      event.currentTarget.value = "";
      return;
    }
    if (file.size > 2_000_000) {
      setNotice("Choose a profile picture up to 2 MB.");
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
      setShouldRemoveProfilePicture(false);
      setNotice("");
    };
    reader.onerror = () => setNotice("The selected image could not be read. Try another image.");
    reader.readAsDataURL(file);
  }

  function handleRemoveProfilePicture() {
    setValue("profilePicture", "", { shouldValidate: true, shouldDirty: true });
    setShouldRemoveProfilePicture(true);
    if (profilePictureInputRef.current) profilePictureInputRef.current.value = "";
    setNotice("Upload a replacement profile picture before saving your changes.");
  }

  async function onSubmit(values: CreatorProfile, connectYoutubeAfterSave = false) {
    if (isEditMode && !isAccountProfile) {
      setNotice("Sign in to save changes to your creator account.");
      return;
    }
    if (!values.profilePicture || shouldRemoveProfilePicture) {
      setError("profilePicture", {
        type: "required",
        message: "Upload your profile picture before saving your profile.",
      });
      setNotice("Upload your profile picture before saving your profile.");
      return;
    }
    if (isCreateAccountProfile && !hasAcceptedTerms) {
      setNotice("Accept the terms and conditions before creating your public profile.");
      return;
    }

    const username = values.username
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "_")
      .replace(/^_+|_+$/g, "");
    if (!username) {
      setError("username", { message: "Use at least one letter or number in your username." });
      return;
    }

    const shouldSaveToAccount = isCreateAccountProfile || isOAuthCompletion || isAccountProfile;
    if (!shouldSaveToAccount) {
      setNotice("Sign in to save your creator profile to your account.");
      return;
    }

    const shouldConnectYoutube =
      connectYoutubeAfterSave ||
      (isCreateAccountProfile && values.socialAccounts.some((account) => account.platform === "YouTube"));
    if (
      shouldConnectYoutube &&
      (!isCreateAccountProfile || !values.socialAccounts.some((account) => account.platform === "YouTube"))
    ) {
      setNotice("Select YouTube before starting channel verification.");
      return;
    }

    if (!isEditMode && values.socialAccounts.length === 0) {
      setNotice("Add at least one social account before creating your profile.");
      return;
    }

    const invalidSocialIndex = values.socialAccounts.findIndex(
      (account) =>
        !(shouldConnectYoutube && account.platform === "YouTube") &&
        (!account.handle.trim() || !z.string().url().safeParse(account.profileUrl).success),
    );
    if (invalidSocialIndex >= 0) {
      if (!values.socialAccounts[invalidSocialIndex].handle.trim()) {
        setError(`socialAccounts.${invalidSocialIndex}.handle`, { message: "Enter your social media name or username." });
      }
      if (!z.string().url().safeParse(values.socialAccounts[invalidSocialIndex].profileUrl).success) {
        setError(`socialAccounts.${invalidSocialIndex}.profileUrl`, { message: "Enter a valid public profile URL." });
      }
      setNotice("Enter a social media name and valid profile link for each selected platform.");
      return;
    }

    setIsSaving(true);
    setNotice("");
    try {
      const response = await fetch("/api/profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role: "influencer",
          username,
          displayName: values.displayName,
          location: values.location,
          contentCategory: values.contentCategory,
          bio: values.bio,
          contactEmail: values.contactEmail,
          showContactEmail: values.showContactEmail,
          ...(isCreateAccountProfile ? { termsAccepted: hasAcceptedTerms } : {}),
          ...(shouldRemoveProfilePicture ? { removeProfilePicture: true } : {}),
          ...(values.profilePicture.startsWith("data:image/")
            ? { profilePictureDataUrl: values.profilePicture }
            : {}),
          videoLinks: values.videoLinks ?? [],
          ...(shouldConnectYoutube ? { connectYoutubeAfterSave: true } : {}),
          socialProfiles: values.socialAccounts
            .filter((account) => !(shouldConnectYoutube && account.platform === "YouTube"))
            .map((account) => ({
              platform: account.platform,
              handle: account.handle,
              url: account.profileUrl,
              isVisible: account.isVisible ?? true,
              metrics: buildStoredSocialMetrics({
                platform: account.platform,
                followerCount: account.metrics?.followerCount,
                averageViews: account.metrics?.averageViews,
                averageLikes: account.metrics?.averageLikes,
              }),
            })),
        }),
      });
      const result: unknown = await response.json();
      const errorMessage =
        typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : "Your profile could not be saved to your account.";

      if (!response.ok) {
        setNotice(errorMessage);
        return;
      }

      try {
        window.localStorage.removeItem(CREATOR_PROFILE_STORAGE_KEY);
        window.sessionStorage.removeItem(PENDING_CREATOR_OAUTH_DRAFT_KEY);
      } catch (error) {
        console.error("Could not clear the saved creator profile draft.", error);
      }
    } catch (error) {
      console.error("Creator profile save request failed.", error);
      setNotice("We couldn’t save your profile to your account. Check your connection and try again.");
      return;
    } finally {
      setIsSaving(false);
    }

    window.location.assign(shouldConnectYoutube ? "/api/youtube/connect" : "/influencer/dashboard");
  }

  if (!isReady) {
    return <p className="py-12 text-center text-[11px] text-stone-500" role="status">Loading your profile form…</p>;
  }

  function onInvalidSubmit() {
    setNotice("Please check the highlighted profile fields before saving.");
  }

  return (
    <section className="mx-auto w-full max-w-[860px]" aria-labelledby="profile-setup-title">
      <header className="mx-auto mb-7 max-w-[620px] text-center">
        <span className="inline-flex rounded-full bg-[#e8f0db] px-3 py-1.5 text-[9px] font-bold tracking-[1.5px] text-green-900">
          {isCreateAccountProfile ? "YOUR PUBLIC PROFILE" : isOAuthCompletion ? "STEP 2 · YOUR PUBLIC PROFILE" : isEditMode ? "YOUR CREATOR PROFILE" : "STEP 2 · YOUR PUBLIC PROFILE"}
        </span>
        <h1 id="profile-setup-title" className="mb-3 mt-3 font-display text-[clamp(32px,5vw,46px)] font-semibold leading-tight tracking-[-2px] text-ink">
          {isCreateAccountProfile ? "Create your public profile." : isEditMode ? "Edit your profile." : "Make your profile feel like you."}
        </h1>
        <p className="text-[12px] leading-7 text-stone-500">
          {isCreateAccountProfile
            ? "Add the details brands need to discover and contact you."
            : isOAuthCompletion
            ? "Complete this profile once to finish setting up your Google account."
            : "Update the details brands see when they discover your creator profile."}
        </p>
      </header>

      <form className="space-y-5 rounded-2xl border border-[#dce5d2] bg-gradient-to-br from-white to-[#f7faf4] p-5 shadow-[0_20px_55px_rgba(38,42,32,.08)] sm:p-7" noValidate onSubmit={handleSubmit((values) => onSubmit(values), onInvalidSubmit)}>
        <fieldset className="grid gap-4 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2 sm:p-5">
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
            <select className={inputClassName} id="profile-content-category" aria-invalid={Boolean(errors.contentCategory)} aria-describedby={errors.contentCategory ? "profile-content-category-error" : undefined} {...register("contentCategory")}>
              <option value="">Choose your content category</option>
              {creatorContentCategories.map((category) => <option key={category}>{category}</option>)}
            </select>
            {errors.contentCategory && <span className="text-[9px] text-red-700" id="profile-content-category-error">{errors.contentCategory.message}</span>}
          </div>
          <div className="flex flex-col gap-2 sm:col-span-2">
            <label className="text-[10px] font-bold text-stone-700" htmlFor="profile-bio">Bio</label>
            <textarea className={`${inputClassName} min-h-28 resize-y py-3`} id="profile-bio" maxLength={500} placeholder="Tell brands what you create and what makes your community special." aria-invalid={Boolean(errors.bio)} aria-describedby={errors.bio ? "profile-bio-error" : undefined} {...register("bio")} />
            {errors.bio && <span className="text-[9px] text-red-700" id="profile-bio-error">{errors.bio.message}</span>}
          </div>
          <label className="flex items-start gap-2.5 text-[10px] leading-5 text-stone-500 sm:col-span-2">
            <input className={`${formCheckboxClassName} mt-1`} type="checkbox" {...register("showContactEmail")} />
            <span>Show this collaboration email on my public profile. Uncheck to keep it private.</span>
          </label>
        </fieldset>

        <fieldset className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
          <legend className="text-[11px] font-bold text-stone-700">Social media links</legend>
          <p className="mb-3 mt-1 text-[10px] leading-5 text-stone-500">
            {isCreateAccountProfile
              ? "Choose your platforms. Connect YouTube to verify your channel and fill in its details automatically."
              : "Choose the platforms you use and add a link to each profile."}
          </p>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {creatorPlatforms.map((platform) => {
              const isSelected = socialAccounts.some((account) => account.platform === platform);
              return (
                <label key={platform} className={`flex min-h-[42px] cursor-pointer items-center gap-2 rounded border px-3 text-[10px] font-semibold ${isSelected ? "border-green-700 bg-lime/20 text-green-950" : "border-stone-200 bg-stone-50 text-stone-600"}`}>
                  <input className={formCheckboxClassName} type="checkbox" checked={isSelected} onChange={() => togglePlatform(platform)} />
                  {platform}
                </label>
              );
            })}
          </div>

          {errors.socialAccounts?.root?.message && <p className="mb-3 text-[9px] text-red-700" role="alert">{errors.socialAccounts.root.message}</p>}
          <div className="space-y-3">
            {fields.map((account, index) => {
              const watchedAccount = socialAccounts[index];
              const liveEngagement = calculateEngagementRate(
                watchedAccount?.metrics?.averageViews ?? null,
                watchedAccount?.metrics?.averageLikes ?? null,
              );
              const liveRating = getEngagementRating(liveEngagement);

              return (
                <fieldset key={account.id} className="rounded-xl border border-[#e3e8dc] bg-[#f7faf4] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <SocialPlatformLogo platform={account.platform} size="sm" />
                      <span className="font-display text-[13px] font-bold text-ink">{account.platform}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {liveEngagement !== null && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d6e2c8] bg-white px-3 py-1 text-[10px] font-bold text-ink">
                          {getEngagementMetricLabel()}: {formatMetricPercent(liveEngagement)}
                          {liveRating && (
                            <span className="rounded-full bg-[#e3f0d3] px-1.5 py-0.5 text-[8px] font-bold text-green-950">
                              {liveRating.label}
                            </span>
                          )}
                        </span>
                      )}
                      <button
                        className="inline-flex min-h-8 items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 text-[9px] font-semibold text-red-700 transition hover:bg-red-50"
                        type="button"
                        aria-label={`Remove ${account.platform} account`}
                        onClick={() => remove(index)}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                        Remove
                      </button>
                    </div>
                  </div>
                  {account.platform === "YouTube" && (
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      {isCreateAccountProfile ? (
                        <button
                          className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#cbd7c3] bg-white px-3 text-[10px] font-bold text-green-900 transition hover:bg-[#f6f9f2] disabled:cursor-not-allowed disabled:opacity-60"
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleSubmit((values) => onSubmit(values, true), onInvalidSubmit)()}
                        >
                          {isSaving ? "Saving profile..." : "Connect YouTube"}
                        </button>
                      ) : isEditMode && isAccountProfile ? (
                        <a
                          className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#cbd7c3] bg-white px-3 text-[10px] font-bold text-green-900 transition hover:bg-[#f6f9f2]"
                          href="/api/youtube/connect"
                        >
                          {watchedAccount?.isConnected ? "Reconnect YouTube" : "Connect YouTube"}
                        </a>
                      ) : (
                        <span className="text-[9px] text-stone-500">Save your creator profile first, then connect YouTube.</span>
                      )}
                      {isCreateAccountProfile && (
                        <p className="w-full text-[9px] leading-5 text-stone-500">
                          Your profile will be saved first. Google will then verify your channel and fill in its details.
                        </p>
                      )}
                      {watchedAccount?.isConnected && (
                        <button
                          className="inline-flex min-h-9 items-center justify-center rounded-md border border-[#cbd7c3] bg-white px-3 text-[10px] font-bold text-green-900 transition hover:bg-[#f6f9f2] disabled:cursor-not-allowed disabled:opacity-60"
                          type="button"
                          disabled={fetchingMetricsFor !== null}
                          onClick={() => void fetchYoutubeMetrics(index, account.id)}
                        >
                          {fetchingMetricsFor === account.id ? "Fetching verified metrics..." : "Fetch YouTube metrics"}
                        </button>
                      )}
                      {youtubeFetchNotice && (
                        <p
                          className={`w-full text-[9px] leading-5 ${youtubeFetchNotice.tone === "error" ? "text-red-700" : "text-green-900"}`}
                          role="status"
                        >
                          {youtubeFetchNotice.message}
                        </p>
                      )}
                      {isEditMode && !watchedAccount?.isConnected && (
                        <p className="w-full text-[9px] leading-5 text-stone-500">
                          Connect your account to automatically add your YouTube username, channel link, and verified metrics.
                        </p>
                      )}
                    </div>
                  )}
                  {account.platform === "YouTube" && isCreateAccountProfile ? (
                    <p className="text-[9px] leading-5 text-stone-500">
                      Connect your Google account to add your verified YouTube username and channel link automatically.
                    </p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="flex flex-col gap-2">
                        <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-account-name`}>{account.platform} name or username</label>
                        <input
                          className={inputClassName}
                          id={`${account.platform}-account-name`}
                          placeholder="@yourname"
                          readOnly={account.platform === "YouTube" && Boolean(watchedAccount?.isConnected)}
                          aria-invalid={Boolean(errors.socialAccounts?.[index]?.handle)}
                          aria-describedby={errors.socialAccounts?.[index]?.handle ? `${account.platform}-account-name-error` : undefined}
                          {...register(`socialAccounts.${index}.handle`)}
                        />
                        {errors.socialAccounts?.[index]?.handle && <span className="text-[9px] text-red-700" id={`${account.platform}-account-name-error`}>{errors.socialAccounts[index]?.handle?.message}</span>}
                      </div>
                      <div className="flex flex-col gap-2">
                        <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-profile-link`}>{account.platform} profile link</label>
                        <input
                          className={inputClassName}
                          id={`${account.platform}-profile-link`}
                          type="url"
                          placeholder="https://"
                          readOnly={account.platform === "YouTube" && Boolean(watchedAccount?.isConnected)}
                          aria-invalid={Boolean(errors.socialAccounts?.[index]?.profileUrl)}
                          aria-describedby={errors.socialAccounts?.[index]?.profileUrl ? `${account.platform}-profile-link-error` : undefined}
                          {...register(`socialAccounts.${index}.profileUrl`)}
                        />
                        {errors.socialAccounts?.[index]?.profileUrl && <span className="text-[9px] text-red-700" id={`${account.platform}-profile-link-error`}>{errors.socialAccounts[index]?.profileUrl?.message}</span>}
                      </div>
                    </div>
                  )}

                  {account.platform === "YouTube" && (isEditMode || isCreateAccountProfile) && !watchedAccount?.isConnected ? (
                    <p className="mt-3 border-t border-[#e3e8dc] pt-3 text-[9px] text-stone-500">
                      Verified YouTube metrics will be available after you connect your channel.
                    </p>
                  ) : (
                  <div className="mt-3 grid gap-3 border-t border-[#e3e8dc] pt-3 sm:grid-cols-3">
                    <div className="flex flex-col gap-2">
                      <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-followers`}>
                        {getFollowerMetricLabel(account.platform)}
                      </label>
                      <input
                        className={inputClassName}
                        id={`${account.platform}-followers`}
                        type="number"
                        min={0}
                        step={1}
                        placeholder="e.g. 50000"
                        readOnly={account.platform === "YouTube" && Boolean(watchedAccount?.isConnected)}
                        {...register(`socialAccounts.${index}.metrics.followerCount`, {
                          setValueAs: parseMetricNumber,
                        })}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-avg-views`}>
                        Avg. views / post <span className="text-stone-400">OPTIONAL</span>
                      </label>
                      <input
                        className={inputClassName}
                        id={`${account.platform}-avg-views`}
                        type="number"
                        min={0}
                        step={1}
                        placeholder="e.g. 18000"
                        readOnly={account.platform === "YouTube" && Boolean(watchedAccount?.isConnected)}
                        {...register(`socialAccounts.${index}.metrics.averageViews`, {
                          setValueAs: parseMetricNumber,
                        })}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <label className="text-[9px] font-semibold text-stone-600" htmlFor={`${account.platform}-avg-likes`}>
                        Avg. likes / post <span className="text-stone-400">OPTIONAL</span>
                      </label>
                      <input
                        className={inputClassName}
                        id={`${account.platform}-avg-likes`}
                        type="number"
                        min={0}
                        step={1}
                        placeholder="e.g. 2400"
                        readOnly={account.platform === "YouTube" && Boolean(watchedAccount?.isConnected)}
                        {...register(`socialAccounts.${index}.metrics.averageLikes`, {
                          setValueAs: parseMetricNumber,
                        })}
                      />
                    </div>
                  </div>
                  )}
                </fieldset>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
          <legend className="text-[11px] font-bold text-stone-700">
            Profile picture <span className="text-red-700">*Required</span>
          </legend>
          <label className={`mt-2 flex cursor-pointer items-center gap-3 rounded-lg border border-dashed bg-[#f7faf4] p-4 text-[10px] transition hover:border-green-700 ${
            errors.profilePicture ? "border-red-400 text-red-700" : "border-[#cbd7c3] text-stone-600"
          }`}>
            {profilePicture ? (
              <span className="relative size-12 shrink-0 overflow-hidden rounded-full">
                <Image
                  src={profilePicture}
                  alt="Current profile picture preview"
                  fill
                  unoptimized
                  className="object-cover"
                />
              </span>
            ) : (
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-lime/20 text-green-900">
                <UserRound size={17} aria-hidden="true" />
              </span>
            )}
            <span>
              <strong className="block text-stone-700">
                {profilePicture ? "Profile picture selected" : "Upload your profile picture"}
              </strong>
              <span>
                {errors.profilePicture?.message ??
                  "Required for your profile · JPG, PNG, or WebP · up to 2 MB"}
              </span>
            </span>
            <input
              ref={profilePictureInputRef}
              className="sr-only"
              type="file"
              name="profilePicture"
              accept="image/jpeg,image/png,image/webp"
              aria-invalid={Boolean(errors.profilePicture)}
              aria-describedby={errors.profilePicture ? "profile-picture-error" : undefined}
              onChange={handleProfilePictureChange}
            />
          </label>
          {errors.profilePicture && (
            <p className="mt-2 text-[9px] text-red-700" id="profile-picture-error" role="alert">
              {errors.profilePicture.message}
            </p>
          )}
          {profilePicture && (
            <button className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-semibold text-red-700 hover:underline" type="button" onClick={handleRemoveProfilePicture}>
              <Trash2 size={13} aria-hidden="true" /> Remove profile photo
            </button>
          )}
        </fieldset>

        {isCreateAccountProfile && (
          <label className="flex items-start gap-2.5 text-[10px] leading-5 text-stone-500">
            <input
              className="mt-1 accent-green-800"
              type="checkbox"
              checked={hasAcceptedTerms}
              onChange={(event) => setHasAcceptedTerms(event.currentTarget.checked)}
            />
            <span>I agree to the Influ Market terms and conditions and confirm this public profile information is accurate.</span>
          </label>
        )}

        <div className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-3">
            <button className="inline-flex min-h-[45px] items-center justify-center gap-2 rounded-md bg-[#14231a] px-5 text-xs font-bold text-white transition hover:bg-green-900 disabled:cursor-not-allowed disabled:opacity-60" type="submit" disabled={isSaving}>
              {isSaving
                ? "Saving profile..."
                : isCreateAccountProfile && socialAccounts.some((account) => account.platform === "YouTube")
                  ? "Save profile & connect YouTube"
                  : isCreateAccountProfile
                    ? "Create public profile"
                    : isOAuthCompletion
                      ? "Save profile and continue"
                      : isEditMode
                        ? "Save profile changes"
                        : "Create profile preview"} <ArrowRight size={15} aria-hidden="true" />
            </button>
            {isEditMode && (
              <Link
                className="inline-flex min-h-[45px] items-center justify-center rounded-md border border-stone-300 bg-white px-5 text-xs font-bold text-stone-600 transition hover:border-green-700 hover:bg-[#f6f9f2]"
                href="/influencer/dashboard"
              >
                Cancel
              </Link>
            )}
          </div>
          {isEditMode && (
            <p className="mt-3 text-[9px] leading-5 text-stone-500">
              Removed accounts are deleted when you save your changes. Removing YouTube also disconnects its verification.
            </p>
          )}
          {socialAccounts.some((account) =>
            account.platform === "YouTube" &&
            !account.isConnected &&
            Boolean(account.handle?.trim() || account.profileUrl?.trim()),
          ) && (
            <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-[10px] leading-5 text-red-700" role="alert">
              Connect your YouTube account first. A username or link alone does not verify ownership or allow metric fetching.
            </p>
          )}
          {notice && <p className="mt-4 rounded-lg border border-lime-strong bg-lime/15 px-3 py-2.5 text-[10px] leading-5 text-green-900" role="status">{notice}</p>}
        </div>
      </form>
    </section>
  );
}
