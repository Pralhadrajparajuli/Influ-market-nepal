export const accountRoles = ["influencer", "brand"] as const;

export type AccountRole = (typeof accountRoles)[number];

export function isAccountRole(role: string): role is AccountRole {
  return role === "influencer" || role === "brand";
}
