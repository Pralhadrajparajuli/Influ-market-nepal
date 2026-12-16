import assert from "node:assert/strict";
import test from "node:test";
import {
  canAdvertiserViewCreatorProfile,
  selectFreeCreatorProfileIds,
  type FreeCreatorCandidate,
} from "../lib/creator-access-rules.ts";

function candidate(
  id: string,
  overrides: Partial<FreeCreatorCandidate> = {},
): FreeCreatorCandidate {
  return {
    id,
    isPublic: true,
    isActive: true,
    isComplete: true,
    lastActivityAt: new Date("1970-01-01T00:00:00.000Z"),
    engagementRate: 4,
    ...overrides,
  };
}

test("daily free access is the same for every advertiser on the same UTC day", () => {
  const profiles = ["a", "b", "c", "d"].map((id) => candidate(id));
  const morning = selectFreeCreatorProfileIds(profiles, new Date("1970-01-03T02:00:00.000Z"));
  const evening = selectFreeCreatorProfileIds(profiles, new Date("1970-01-03T22:00:00.000Z"));

  assert.deepEqual([...morning], [...evening]);
  assert.equal(morning.size, 2);
});

test("activity updates within a UTC day do not change that day's selection", () => {
  const morningProfiles = [
    candidate("a", { lastActivityAt: new Date("1970-01-03T08:00:00.000Z") }),
    candidate("b", { lastActivityAt: new Date("1970-01-02T18:00:00.000Z") }),
    candidate("c", { lastActivityAt: new Date("1970-01-01T10:00:00.000Z") }),
  ];
  const eveningProfiles = [
    candidate("a", { lastActivityAt: new Date("1970-01-03T22:00:00.000Z") }),
    candidate("b", { lastActivityAt: new Date("1970-01-02T18:00:00.000Z") }),
    candidate("c", { lastActivityAt: new Date("1970-01-01T10:00:00.000Z") }),
  ];

  assert.deepEqual(
    [...selectFreeCreatorProfileIds(morningProfiles, new Date("1970-01-03T09:00:00.000Z"))],
    [...selectFreeCreatorProfileIds(eveningProfiles, new Date("1970-01-03T23:00:00.000Z"))],
  );
});

test("daily rotation gives every eligible creator a free-access opportunity", () => {
  const profiles = ["a", "b", "c", "d"].map((id) => candidate(id));
  const selectedOverFourDays = new Set<string>();

  for (let day = 0; day < 4; day += 1) {
    for (const id of selectFreeCreatorProfileIds(profiles, new Date(Date.UTC(1970, 0, day + 1)))) {
      selectedOverFourDays.add(id);
    }
  }

  assert.deepEqual([...selectedOverFourDays].sort(), ["a", "b", "c", "d"]);
});

test("only active, complete, public profiles are eligible for free selection", () => {
  const profiles = [
    candidate("active"),
    candidate("inactive", { isActive: false }),
    candidate("incomplete", { isComplete: false }),
    candidate("private", { isPublic: false }),
  ];

  assert.deepEqual(
    [...selectFreeCreatorProfileIds(profiles, new Date("1970-01-01T00:00:00.000Z"))],
    ["active"],
  );
});

test("profile ranking favors recent activity and stronger engagement", () => {
  const now = new Date("1970-01-01T00:00:00.000Z");
  const profiles = [
    candidate("recent-and-engaged", {
      lastActivityAt: now,
      engagementRate: 10,
    }),
    candidate("stale", {
      lastActivityAt: new Date("1969-01-01T00:00:00.000Z"),
      engagementRate: 1,
    }),
    candidate("recent-low-engagement", {
      lastActivityAt: now,
      engagementRate: 0,
    }),
  ];

  assert.deepEqual(
    [...selectFreeCreatorProfileIds(profiles, now)],
    ["recent-and-engaged", "recent-low-engagement"],
  );
});

test("free access does not require or consume a subscription unlock", () => {
  assert.equal(canAdvertiserViewCreatorProfile({
    hasFreeAccess: true,
    hasActiveSubscription: false,
    hasCurrentSubscriptionUnlock: false,
  }), true);
});

test("paid profiles require an unlock from the current active subscription", () => {
  assert.equal(canAdvertiserViewCreatorProfile({
    hasFreeAccess: false,
    hasActiveSubscription: false,
    hasCurrentSubscriptionUnlock: true,
  }), false);
  assert.equal(canAdvertiserViewCreatorProfile({
    hasFreeAccess: false,
    hasActiveSubscription: true,
    hasCurrentSubscriptionUnlock: false,
  }), false);
  assert.equal(canAdvertiserViewCreatorProfile({
    hasFreeAccess: false,
    hasActiveSubscription: true,
    hasCurrentSubscriptionUnlock: true,
  }), true);
});
