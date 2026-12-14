export type StoredSocialMetrics = Record<string, string | number | null>;

export type CreatorSocialMetrics = {
  followerCount?: number | null;
  averageViews?: number | null;
  averageLikes?: number | null;
  engagementRate?: number | null;
};

export type AggregatedCreatorMetrics = {
  totalFollowers: number | null;
  averageViewsPerPost: number | null;
  averageLikesPerPost: number | null;
  engagementRate: number | null;
  trackedPlatformsCount: number;
};

const FOLLOWER_METRIC_KEYS = new Set([
  "followers",
  "followercount",
  "followerscount",
  "subscribers",
  "subscribercount",
]);

const AVERAGE_VIEWS_METRIC_KEYS = new Set([
  "averageviews",
  "averageviewsperpost",
  "avgviews",
  "avgviewsperpost",
  "viewsperpost",
]);

const AVERAGE_LIKES_METRIC_KEYS = new Set([
  "averagelikes",
  "averagelikesperpost",
  "avglikes",
  "avglikesperpost",
  "likesperpost",
]);

const ENGAGEMENT_RATE_METRIC_KEYS = new Set([
  "engagementrate",
  "engagement",
]);

function normalizeMetricKey(key: string) {
  return key.toLowerCase().replace(/[_\s-]/g, "");
}

export function parseMetricNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replaceAll(",", "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed) : null;
  }
  return null;
}

export function parseMetricDecimal(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? Number(value.toFixed(2)) : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replaceAll(",", "").replace("%", "");
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed >= 0 ? Number(parsed.toFixed(2)) : null;
  }
  return null;
}

function findMetricValue(
  metrics: StoredSocialMetrics | null | undefined,
  acceptedKeys: Set<string>,
): unknown {
  if (!metrics) return undefined;
  return Object.entries(metrics).find(([key]) => acceptedKeys.has(normalizeMetricKey(key)))?.[1];
}

export function calculateEngagementRate(
  followerCount: number | null,
  averageLikes: number | null,
): number | null {
  if (followerCount === null || followerCount <= 0 || averageLikes === null || averageLikes < 0) {
    return null;
  }
  return Number(((averageLikes / followerCount) * 100).toFixed(2));
}

export function parseSocialMetrics(metrics?: StoredSocialMetrics | null): CreatorSocialMetrics {
  const followerCount = parseMetricNumber(findMetricValue(metrics, FOLLOWER_METRIC_KEYS));
  const averageViews = parseMetricNumber(findMetricValue(metrics, AVERAGE_VIEWS_METRIC_KEYS));
  const averageLikes = parseMetricNumber(findMetricValue(metrics, AVERAGE_LIKES_METRIC_KEYS));
  const storedEngagement = parseMetricDecimal(findMetricValue(metrics, ENGAGEMENT_RATE_METRIC_KEYS));
  const engagementRate = storedEngagement ?? calculateEngagementRate(followerCount, averageLikes);

  return {
    followerCount,
    averageViews,
    averageLikes,
    engagementRate,
  };
}

export function buildStoredSocialMetrics(input: {
  platform: string;
  followerCount?: number | string | null;
  averageViews?: number | string | null;
  averageLikes?: number | string | null;
}): StoredSocialMetrics {
  const followerCount = parseMetricNumber(input.followerCount);
  const averageViews = parseMetricNumber(input.averageViews);
  const averageLikes = parseMetricNumber(input.averageLikes);
  const engagementRate = calculateEngagementRate(followerCount, averageLikes);

  const stored: StoredSocialMetrics = {};
  if (followerCount !== null) {
    if (input.platform.toLowerCase() === "youtube") {
      stored.subscribers = followerCount;
    } else {
      stored.followers = followerCount;
    }
  }
  if (averageViews !== null) stored.averageViews = averageViews;
  if (averageLikes !== null) stored.averageLikes = averageLikes;
  if (engagementRate !== null) stored.engagementRate = engagementRate;

  return stored;
}

export function summarizeCreatorMetrics(
  accounts: ReadonlyArray<{ metrics?: CreatorSocialMetrics | StoredSocialMetrics | null }>,
): AggregatedCreatorMetrics {
  const parsed = accounts.map((account) => {
    const raw = account.metrics;
    if (
      raw &&
      typeof raw === "object" &&
      "followerCount" in raw &&
      ("averageViews" in raw || "averageLikes" in raw)
    ) {
      const typed = raw as CreatorSocialMetrics;
      const followerCount = typed.followerCount ?? null;
      const averageViews = typed.averageViews ?? null;
      const averageLikes = typed.averageLikes ?? null;
      const engagementRate =
        calculateEngagementRate(followerCount, averageLikes) ?? typed.engagementRate ?? null;
      return { followerCount, averageViews, averageLikes, engagementRate };
    }
    return parseSocialMetrics(raw as StoredSocialMetrics | null | undefined);
  });

  const followerValues = parsed
    .map((item) => item.followerCount)
    .filter((value): value is number => typeof value === "number");
  const viewValues = parsed
    .map((item) => item.averageViews)
    .filter((value): value is number => typeof value === "number");
  const likeValues = parsed
    .map((item) => item.averageLikes)
    .filter((value): value is number => typeof value === "number");

  const totalFollowers = followerValues.length
    ? followerValues.reduce((sum, count) => sum + count, 0)
    : null;
  const averageViewsPerPost = viewValues.length
    ? Math.round(viewValues.reduce((sum, count) => sum + count, 0) / viewValues.length)
    : null;
  const averageLikesPerPost = likeValues.length
    ? Math.round(likeValues.reduce((sum, count) => sum + count, 0) / likeValues.length)
    : null;

  const engagementRates = parsed
    .map((item) => item.engagementRate)
    .filter((value): value is number => typeof value === "number");
  const engagementRate = engagementRates.length
    ? Number((engagementRates.reduce((sum, rate) => sum + rate, 0) / engagementRates.length).toFixed(2))
    : null;

  return {
    totalFollowers,
    averageViewsPerPost,
    averageLikesPerPost,
    engagementRate,
    trackedPlatformsCount: followerValues.length,
  };
}

export function getFollowerMetricLabel(platform: string) {
  return platform.toLowerCase() === "youtube" ? "Subscribers" : "Followers";
}

export function formatCompactCount(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Not listed";
  return new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: value >= 10_000 ? 1 : 0,
  }).format(value);
}

export function formatMetricPercent(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Not listed";
  return `${value.toFixed(value >= 10 ? 1 : 2).replace(/\.00$/, "")}%`;
}

export type EngagementRating = {
  label: "Very high" | "Good" | "Average" | "Low";
  tone: "excellent" | "good" | "average" | "low";
};

export function getEngagementRating(rate: number | null | undefined): EngagementRating | null {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return null;
  if (rate >= 6) return { label: "Very high", tone: "excellent" };
  if (rate >= 3) return { label: "Good", tone: "good" };
  if (rate >= 1) return { label: "Average", tone: "average" };
  return { label: "Low", tone: "low" };
}
