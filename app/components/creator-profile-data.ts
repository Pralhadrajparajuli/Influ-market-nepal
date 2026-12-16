import type { CreatorSocialMetrics } from "@/lib/social-metrics";

export const CREATOR_PROFILE_STORAGE_KEY = "influ-market.creator-profile";
export const PENDING_CREATOR_OAUTH_DRAFT_KEY = "influ-market.pending-creator-oauth-draft";

export const creatorPlatforms = ["YouTube", "Facebook", "Instagram", "TikTok"] as const;

export type CreatorPlatform = (typeof creatorPlatforms)[number];

export const creatorContentCategories = [
  "Art & design",
  "Automotive",
  "Beauty & fashion",
  "Business & entrepreneurship",
  "Education",
  "Entertainment",
  "Fitness & wellness",
  "Food & lifestyle",
  "Gaming",
  "Home & DIY",
  "Music",
  "Parenting & family",
  "Pets",
  "Personal finance",
  "Photography",
  "Science & technology",
  "Sports",
  "Travel",
  "Other",
] as const;

export type CreatorSocialAccount = {
  platform: CreatorPlatform;
  handle: string;
  profileUrl: string;
  isConnected?: boolean;
  isVisible?: boolean;
  metrics?: CreatorSocialMetrics;
};

export type CreatorProfile = {
  displayName: string;
  username: string;
  location: string;
  contactEmail: string;
  showContactEmail: boolean;
  bio: string;
  contentCategory: string;
  profilePicture: string;
  socialAccounts: CreatorSocialAccount[];
  videoLinks?: string[];
};

export function isCreatorProfile(value: unknown): value is CreatorProfile {
  if (typeof value !== "object" || value === null) return false;
  const profile = value as Record<string, unknown>;
  if (
    typeof profile.displayName !== "string" ||
    typeof profile.username !== "string" ||
    typeof profile.location !== "string" ||
    typeof profile.contactEmail !== "string" ||
    typeof profile.showContactEmail !== "boolean" ||
    typeof profile.bio !== "string" ||
    typeof profile.contentCategory !== "string" ||
    typeof profile.profilePicture !== "string" ||
    !Array.isArray(profile.socialAccounts)
  ) {
    return false;
  }

  return profile.socialAccounts.every((account: unknown) => {
    if (typeof account !== "object" || account === null) return false;
    const socialAccount = account as Record<string, unknown>;
    if (socialAccount.handle === undefined) socialAccount.handle = "";
    return (
      typeof socialAccount.platform === "string" &&
      creatorPlatforms.includes(socialAccount.platform as CreatorPlatform) &&
      typeof socialAccount.handle === "string" &&
      typeof socialAccount.profileUrl === "string"
    );
  });
}
