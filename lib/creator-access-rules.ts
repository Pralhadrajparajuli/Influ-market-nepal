export const FREE_CREATOR_PROFILE_LIMIT = 2;
const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

export type FreeCreatorCandidate = {
  id: string;
  isPublic: boolean;
  isActive: boolean;
  isComplete: boolean;
  lastActivityAt: Date | null;
  engagementRate: number | null;
};

function getProfileQuality(candidate: FreeCreatorCandidate, now: Date) {
  const currentDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const activityDay = candidate.lastActivityAt
    ? Date.UTC(
        candidate.lastActivityAt.getUTCFullYear(),
        candidate.lastActivityAt.getUTCMonth(),
        candidate.lastActivityAt.getUTCDate(),
      )
    : null;
  const ageInDays = activityDay !== null
    ? Math.max(0, (currentDay - activityDay) / DAY_IN_MILLISECONDS)
    : Number.POSITIVE_INFINITY;
  const activityScore = Number.isFinite(ageInDays) ? 1 / (1 + ageInDays / 30) : 0;
  const engagementRate = Math.max(0, Math.min(candidate.engagementRate ?? 0, 20));
  const engagementScore = Math.log1p(engagementRate) / Math.log1p(20);

  return activityScore * 0.4 + engagementScore * 0.6;
}

export function selectFreeCreatorProfileIds(
  candidates: readonly FreeCreatorCandidate[],
  now = new Date(),
) {
  const rankedCandidates = candidates
    .filter((candidate) => candidate.isPublic && candidate.isActive && candidate.isComplete)
    .map((candidate) => ({
      id: candidate.id,
      quality: getProfileQuality(candidate, now),
    }))
    .sort((left, right) => right.quality - left.quality || left.id.localeCompare(right.id));

  if (rankedCandidates.length <= FREE_CREATOR_PROFILE_LIMIT) {
    return new Set(rankedCandidates.map((candidate) => candidate.id));
  }

  const utcDay = Math.floor(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  ) / DAY_IN_MILLISECONDS);
  const startIndex = utcDay % rankedCandidates.length;

  return new Set(
    Array.from({ length: FREE_CREATOR_PROFILE_LIMIT }, (_, offset) =>
      rankedCandidates[(startIndex + offset) % rankedCandidates.length].id,
    ),
  );
}

export function canAdvertiserViewCreatorProfile(input: {
  hasFreeAccess: boolean;
  hasActiveSubscription: boolean;
  hasCurrentSubscriptionUnlock: boolean;
}) {
  return input.hasFreeAccess || (input.hasActiveSubscription && input.hasCurrentSubscriptionUnlock);
}
