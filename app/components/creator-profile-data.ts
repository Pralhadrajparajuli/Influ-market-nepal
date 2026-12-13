export const CREATOR_PROFILE_STORAGE_KEY = "influ-market.creator-profile";
export const DEMO_CREATOR_USERNAME = "maya-chen";
export const DEMO_CREATOR_IMAGE =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=960&q=90";

export const creatorPlatforms = ["YouTube", "Facebook", "Instagram", "TikTok"] as const;

export type CreatorPlatform = (typeof creatorPlatforms)[number];

export type CreatorSocialAccount = {
  platform: CreatorPlatform;
  handle: string;
  followers: string;
  engagement: string;
  averageViews: string;
  averageLikes: string;
  profileUrl: string;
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
};

export const demoCreatorProfile: CreatorProfile = {
  displayName: "Maya Chen",
  username: DEMO_CREATOR_USERNAME,
  location: "Los Angeles, CA",
  contactEmail: "maya.chen@example.com",
  showContactEmail: true,
  bio: "Making everyday wellness feel a little more joyful. I share thoughtful routines, nourishing recipes, and honest conversations about finding balance — with a community that believes small steps add up.",
  contentCategory: "Wellness & lifestyle",
  profilePicture: DEMO_CREATOR_IMAGE,
  socialAccounts: [
    {
      platform: "Instagram",
      handle: "@mayachen",
      followers: "84.2K",
      engagement: "4.8%",
      averageViews: "32K",
      averageLikes: "4.1K",
      profileUrl: "https://www.instagram.com/",
    },
    {
      platform: "YouTube",
      handle: "@mayachencreates",
      followers: "26.5K",
      engagement: "6.2%",
      averageViews: "18K",
      averageLikes: "1.7K",
      profileUrl: "https://www.youtube.com/",
    },
  ],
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
    return (
      typeof socialAccount.platform === "string" &&
      creatorPlatforms.includes(socialAccount.platform as CreatorPlatform) &&
      typeof socialAccount.handle === "string" &&
      typeof socialAccount.followers === "string" &&
      typeof socialAccount.engagement === "string" &&
      typeof socialAccount.averageViews === "string" &&
      typeof socialAccount.averageLikes === "string" &&
      typeof socialAccount.profileUrl === "string"
    );
  });
}
