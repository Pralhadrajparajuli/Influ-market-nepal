import type { Metadata } from "next";
import CreatorMarketplace from "../../../components/creator-marketplace";

export const metadata: Metadata = {
  title: "Discover creators | Influ Market",
  description: "Search and unlock public creator profiles.",
  robots: { index: false, follow: false },
};

export default function BrandCreatorDiscoveryPage() {
  return <CreatorMarketplace />;
}
