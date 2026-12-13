import type { Metadata } from "next";
import { DEMO_CREATOR_USERNAME } from "../../components/creator-profile-data";
import { marketplaceCreators } from "../../components/creator-marketplace-data";
import CreatorPublicProfile from "../../components/creator-public-profile";

export const dynamicParams = true;

export function generateStaticParams() {
  return [
    { username: DEMO_CREATOR_USERNAME },
    ...marketplaceCreators.map(({ username }) => ({ username })),
  ];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  if (username === DEMO_CREATOR_USERNAME) {
    return {
      title: "Maya Chen, wellness creator | Influ Market",
      description:
        "Explore Maya Chen’s creator profile, social platform metrics, and partnership contact details on Influ Market.",
      robots: { index: false, follow: true },
      openGraph: {
        title: "Maya Chen, wellness creator | Influ Market",
        description: "A sample creator profile on Influ Market.",
        type: "profile",
      },
    };
  }

  return {
    title: "Creator profile | Influ Market",
    robots: { index: false, follow: true },
  };
}

export default async function InfluencerPublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return <CreatorPublicProfile username={username} />;
}
