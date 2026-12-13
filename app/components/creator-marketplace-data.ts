import type { CreatorProfile } from "./creator-profile-data";

export type MarketplaceCreator = CreatorProfile & {
  totalFollowers: number;
  followerLabel: string;
};

export const marketplaceCreators: MarketplaceCreator[] = [
  {
    displayName: "Noah Williams",
    username: "noah-williams",
    location: "London, UK",
    contactEmail: "noah.williams@example.com",
    showContactEmail: true,
    bio: "A travel filmmaker exploring overlooked cities, independent hotels, and the people building more thoughtful ways to travel.",
    contentCategory: "Travel",
    profilePicture: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=960&q=90",
    totalFollowers: 92500,
    followerLabel: "92K",
    socialAccounts: [
      {
        platform: "YouTube",
        handle: "@noahroams",
        profileUrl: "https://www.youtube.com/",
      },
      {
        platform: "Instagram",
        handle: "@noahroams",
        profileUrl: "https://www.instagram.com/",
      },
    ],
  },
  {
    displayName: "Priya Shah",
    username: "priya-shah",
    location: "Toronto, Canada",
    contactEmail: "priya.shah@example.com",
    showContactEmail: true,
    bio: "Beauty educator sharing practical routines, ingredient explainers, and thoughtful recommendations for every skin type.",
    contentCategory: "Beauty & fashion",
    profilePicture: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=960&q=90",
    totalFollowers: 178000,
    followerLabel: "178K",
    socialAccounts: [
      {
        platform: "TikTok",
        handle: "@priyabeauty",
        profileUrl: "https://www.tiktok.com/",
      },
      {
        platform: "Instagram",
        handle: "@priyabeauty",
        profileUrl: "https://www.instagram.com/",
      },
    ],
  },
  {
    displayName: "Leo Martins",
    username: "leo-martins",
    location: "Lisbon, Portugal",
    contactEmail: "leo.martins@example.com",
    showContactEmail: true,
    bio: "Food creator focused on relaxed hosting, seasonal ingredients, and recipes that make a table feel inviting.",
    contentCategory: "Food & lifestyle",
    profilePicture: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=960&q=90",
    totalFollowers: 145600,
    followerLabel: "146K",
    socialAccounts: [
      {
        platform: "TikTok",
        handle: "@leocooks",
        profileUrl: "https://www.tiktok.com/",
      },
      {
        platform: "Instagram",
        handle: "@leocooks",
        profileUrl: "https://www.instagram.com/",
      },
    ],
  },
  {
    displayName: "Amara Okafor",
    username: "amara-okafor",
    location: "Berlin, Germany",
    contactEmail: "amara.okafor@example.com",
    showContactEmail: true,
    bio: "Technology storyteller making digital products, design systems, and emerging tools easier to understand.",
    contentCategory: "Technology",
    profilePicture: "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=960&q=90",
    totalFollowers: 68400,
    followerLabel: "68K",
    socialAccounts: [
      {
        platform: "YouTube",
        handle: "@amaratech",
        profileUrl: "https://www.youtube.com/",
      },
      {
        platform: "Instagram",
        handle: "@amaratech",
        profileUrl: "https://www.instagram.com/",
      },
    ],
  },
  {
    displayName: "Sofia Reyes",
    username: "sofia-reyes",
    location: "Miami, FL",
    contactEmail: "sofia.reyes@example.com",
    showContactEmail: true,
    bio: "Fitness coach sharing realistic strength routines, recovery habits, and sustainable wellness for busy lives.",
    contentCategory: "Fitness & wellness",
    profilePicture: "https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=960&q=90",
    totalFollowers: 211300,
    followerLabel: "211K",
    socialAccounts: [
      {
        platform: "TikTok",
        handle: "@sofia.moves",
        profileUrl: "https://www.tiktok.com/",
      },
      {
        platform: "Instagram",
        handle: "@sofia.moves",
        profileUrl: "https://www.instagram.com/",
      },
    ],
  },
];

export function getMarketplaceCreator(username: string) {
  return marketplaceCreators.find((creator) => creator.username === username);
}
