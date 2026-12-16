export const accountRoles = ["influencer", "brand"] as const;

export type AccountRole = (typeof accountRoles)[number];
export type AccountType = "INFLUENCER" | "ADVERTISER";

export function toAccountType(role: AccountRole): AccountType {
  return role === "influencer" ? "INFLUENCER" : "ADVERTISER";
}

export function toAccountRole(accountType: string): AccountRole | null {
  if (accountType === "INFLUENCER") return "influencer";
  if (accountType === "ADVERTISER") return "brand";
  return null;
}

export function isAccountRole(role: string): role is AccountRole {
  return role === "influencer" || role === "brand";
}
