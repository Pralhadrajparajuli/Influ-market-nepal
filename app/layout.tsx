import type { Metadata, Viewport } from "next";
import { DM_Sans, Manrope } from "next/font/google";
import "./tailwind.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-dm-sans",
  display: "swap",
});
const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

const siteDescription =
  "Discover influencers, connect with brands, and create powerful collaborations.";

const pageTitle = "Influ Market | Where Brands Meet Influencers";

export const metadata: Metadata = {
  title: pageTitle,
  description: siteDescription,
  applicationName: "Influ Market",
  keywords: [
    "creator marketplace",
    "influencer discovery",
    "influencer marketing marketplace",
    "brand partnerships",
    "content creators",
  ],
  openGraph: {
    title: pageTitle,
    description: siteDescription,
    type: "website",
    siteName: "Influ Market",
  },
  twitter: {
    card: "summary_large_image",
    title: pageTitle,
    description: siteDescription,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#151619",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${dmSans.variable} ${manrope.variable} font-sans antialiased`}>{children}</body>
    </html>
  );
}
