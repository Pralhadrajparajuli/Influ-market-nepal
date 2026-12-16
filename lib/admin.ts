export function isAuthorizedAdmin(email: string | null | undefined, emailVerified: boolean) {
  if (!email || !emailVerified) return false;
  const allowedEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return allowedEmails.includes(email.trim().toLowerCase());
}
