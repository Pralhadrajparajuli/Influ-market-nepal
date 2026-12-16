import assert from "node:assert/strict";
import test from "node:test";
import { getPublicUserAccessFields } from "../lib/rbac.ts";

test("public account creation cannot assign an admin role or suspended status", () => {
  assert.deepEqual(getPublicUserAccessFields({
    role: "ADMIN",
    accountType: "ADVERTISER",
    status: "suspended",
  }), {
    role: "USER",
    accountType: "ADVERTISER",
    status: "active",
  });
});

test("legacy creator and brand values map to the matching regular account type", () => {
  assert.equal(getPublicUserAccessFields({ legacyRole: "influencer" }).accountType, "INFLUENCER");
  assert.equal(getPublicUserAccessFields({ legacyRole: "brand" }).accountType, "ADVERTISER");
});

test("unknown public account types do not create an administrative account", () => {
  assert.deepEqual(getPublicUserAccessFields({ accountType: "SUPER_ADMIN" }), {
    role: "USER",
    accountType: "INFLUENCER",
    status: "active",
  });
});
