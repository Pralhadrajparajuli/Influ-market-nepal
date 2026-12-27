import type { CreatorPlatform } from "./creator-profile-data";

type SocialPlatformLogoProps = {
  platform: CreatorPlatform | string;
  size?: "xs" | "sm" | "md";
};

export function getPlatformAccentBarClass(platform: string) {
  switch (platform.toLowerCase()) {
    case "youtube":
      return "bg-[#FF0000]";
    case "instagram":
      return "bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF]";
    case "tiktok":
      return "bg-gradient-to-r from-[#25F4EE] via-[#111111] to-[#FE2C55]";
    case "facebook":
      return "bg-[#1877F2]";
    default:
      return "bg-[#14251b]";
  }
}

export default function SocialPlatformLogo({
  platform,
  size = "md",
}: SocialPlatformLogoProps) {
  const normalized = platform.toLowerCase();
  const boxClass = size === "xs"
    ? "size-5 rounded-full"
    : size === "sm"
      ? "size-8 rounded-lg"
      : "size-11 rounded-xl";
  const iconClass = size === "xs"
    ? "size-3"
    : size === "sm"
      ? "size-4"
      : "size-6";

  if (normalized === "youtube") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center bg-[#FF0000]/10 ring-1 ring-[#FF0000]/20 ${boxClass}`}
        aria-hidden="true"
      >
        <svg className={iconClass} viewBox="0 0 24 24" fill="none">
          <path
            d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58 2.78 2.78 0 0 0 1.94 2C5.12 20 12 20 12 20s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58Z"
            fill="#FF0000"
          />
          <path d="m9.75 15.02 5.75-3.02-5.75-3.02v6.04Z" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (normalized === "instagram") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] shadow-xs ${boxClass}`}
        aria-hidden="true"
      >
        <svg className={iconClass} viewBox="0 0 24 24" fill="none">
          <rect
            x="3.2"
            y="3.2"
            width="17.6"
            height="17.6"
            rx="5.2"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
          <circle cx="12" cy="12" r="4" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="17.3" cy="6.7" r="1.2" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (normalized === "tiktok") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center bg-[#0F0F0F] shadow-xs ${boxClass}`}
        aria-hidden="true"
      >
        <svg className={iconClass} viewBox="0 0 24 24" fill="none">
          <path
            d="M16.5 4.5c.8 1.5 2.1 2.5 3.7 2.8v2.8c-1.5-.1-2.9-.6-4.1-1.4v6.1a5.3 5.3 0 1 1-4.6-5.2v2.9a2.5 2.5 0 1 0 1.8 2.4V3.5h2.9c.1.3.2.7.3 1Z"
            fill="#25F4EE"
            transform="translate(-0.6 -0.4)"
          />
          <path
            d="M16.5 4.5c.8 1.5 2.1 2.5 3.7 2.8v2.8c-1.5-.1-2.9-.6-4.1-1.4v6.1a5.3 5.3 0 1 1-4.6-5.2v2.9a2.5 2.5 0 1 0 1.8 2.4V3.5h2.9c.1.3.2.7.3 1Z"
            fill="#FE2C55"
            transform="translate(0.6 0.4)"
          />
          <path
            d="M16.5 4.5c.8 1.5 2.1 2.5 3.7 2.8v2.8c-1.5-.1-2.9-.6-4.1-1.4v6.1a5.3 5.3 0 1 1-4.6-5.2v2.9a2.5 2.5 0 1 0 1.8 2.4V3.5h2.9c.1.3.2.7.3 1Z"
            fill="#FFFFFF"
          />
        </svg>
      </span>
    );
  }

  if (normalized === "facebook") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center bg-[#1877F2] shadow-xs ${boxClass}`}
        aria-hidden="true"
      >
        <svg className={iconClass} viewBox="0 0 24 24" fill="none">
          <path
            d="M13.8 20v-7.2h2.4l.4-2.8h-2.8V8.2c0-.8.2-1.4 1.4-1.4h1.5V4.3c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8V10H8.3v2.8h2.5V20h3Z"
            fill="#FFFFFF"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-[#edf4df] text-xs font-bold text-green-950 ${boxClass}`}
      aria-hidden="true"
    >
      {platform.slice(0, 2).toUpperCase()}
    </span>
  );
}
