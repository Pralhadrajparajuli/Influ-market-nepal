import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

export function getYoutubeOAuthConfig() {
  const clientId = process.env.AUTH_GOOGLE_ID;
  const clientSecret = process.env.AUTH_GOOGLE_SECRET;
  const appUrl = process.env.APP_URL || process.env.BETTER_AUTH_URL;
  const encryptionSecret = process.env.OAUTH_TOKEN_ENCRYPTION_KEY;

  if (!clientId || !clientSecret || !appUrl || !encryptionSecret || encryptionSecret.length < 32) {
    throw new Error("YouTube OAuth credentials, app URL, and token encryption key must be configured.");
  }

  return {
    clientId,
    clientSecret,
    redirectUri: new URL("/api/youtube/callback", appUrl).toString(),
    encryptionKey: createHash("sha256").update(encryptionSecret).digest(),
  };
}

export function hashOAuthState(state: string) {
  return createHash("sha256").update(state).digest("hex");
}

export function createCodeChallenge(codeVerifier: string) {
  return createHash("sha256").update(codeVerifier).digest("base64url");
}

export function encryptOAuthToken(token: string, encryptionKey: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptOAuthToken(encryptedToken: string, encryptionKey: Buffer) {
  const [iv, authTag, encrypted] = encryptedToken.split(".").map((part) => Buffer.from(part, "base64url"));
  if (!iv || !authTag || !encrypted || iv.length !== 12 || authTag.length !== 16) {
    throw new Error("Stored YouTube authorization token is invalid.");
  }

  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
}

export function getYoutubeChannelLookup(urlValue: string): {
  parameter: "id" | "forHandle" | "forUsername";
  value: string;
} | null {
  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    return null;
  }

  const hostname = url.hostname.toLowerCase();
  if (!["youtube.com", "www.youtube.com", "m.youtube.com"].includes(hostname)) return null;

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments[0]?.startsWith("@")) {
    return { parameter: "forHandle", value: segments[0].slice(1) };
  }
  if (segments.length >= 2 && segments[0] === "channel" && /^UC[\w-]{22}$/.test(segments[1])) {
    return { parameter: "id", value: segments[1] };
  }
  if (segments.length >= 2 && segments[0] === "user") {
    return { parameter: "forUsername", value: segments[1] };
  }
  return null;
}

export async function fetchYoutubeData<T>(
  resource: string,
  parameters: Record<string, string>,
  accessToken: string,
): Promise<T> {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`);
  url.search = new URLSearchParams(parameters).toString();
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`YouTube API request failed with status ${response.status}.`);
  }
  return response.json() as Promise<T>;
}
