export type PlatformRole = "ADMIN" | "USER";
export type PlatformAccountType = "INFLUENCER" | "ADVERTISER";

export function getPublicUserAccessFields(input: Record<string, unknown>) {
  const requestedType = input.accountType ?? input.oauthAccountType ?? input.legacyRole;
  const accountType: PlatformAccountType =
    requestedType === "ADVERTISER" || requestedType === "brand"
      ? "ADVERTISER"
      : "INFLUENCER";

  return {
    role: "USER" as const,
    accountType,
    status: "active" as const,
  };
}
