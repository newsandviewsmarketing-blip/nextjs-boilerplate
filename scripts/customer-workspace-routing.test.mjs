import assert from "node:assert/strict";
import { test } from "node:test";
import { customerSetupDestination, shouldOpenCustomerHome } from "../lib/customer-workspace.ts";

test("Only active customer-only accounts default to the customer workspace", () => {
  const member = { profile: { primary_role: "user", account_status: "active" }, roles: ["user"] };
  assert.equal(shouldOpenCustomerHome(member), true);
  assert.equal(shouldOpenCustomerHome(member, "account"), false);
  assert.equal(shouldOpenCustomerHome({ ...member, roles: ["user", "veterinarian"] }), false);
  assert.equal(shouldOpenCustomerHome({ ...member, profile: { ...member.profile, primary_role: "veterinarian" }}), false);
  assert.equal(shouldOpenCustomerHome({ ...member, profile: { ...member.profile, account_status: "suspended" }}), false);
  assert.equal(shouldOpenCustomerHome({ profile: null, roles: [] }), false);
});

test("Customer home resumes onboarding instead of bypassing review", () => {
  assert.equal(customerSetupDestination(null), null);
  assert.equal(customerSetupDestination({ review_status: "approved", completed_at: "yesterday" }), null);
  assert.equal(customerSetupDestination({ review_status: "pending", completed_at: null }), "/register/complete");
  assert.equal(customerSetupDestination({ review_status: "pending", completed_at: "yesterday" }), "/register/status");
  assert.equal(customerSetupDestination({ review_status: "rejected", completed_at: "yesterday" }), "/register/complete");
  assert.match(customerSetupDestination(null, true), /^\/dashboard\?section=account&error=/);
});

test("Customer setup preserves review and rejects unavailable gate reads even with cached approval", () => {
  const approved = { review_status: "approved", completed_at: "2026-12-07" };
  assert.match(customerSetupDestination(approved, true), /^\/dashboard\?section=account&error=/);
  assert.equal(customerSetupDestination({ review_status: "correction_requested", completed_at: "2026-12-07" }), "/register/complete");
  assert.equal(customerSetupDestination({ review_status: "unknown", completed_at: null }), "/register/complete");
});

test("Provider memberships and inactive accounts do not default to customer home", () => {
  const profile = { primary_role: "user", account_status: "active" };
  for (const role of ["veterinarian", "professional", "company", "candidate", "laboratory", "admin"]) {
    assert.equal(shouldOpenCustomerHome({ profile, roles: ["user", role] }), false);
  }
  for (const status of ["pending", "suspended", "inactive"]) {
    assert.equal(shouldOpenCustomerHome({ profile: { ...profile, account_status: status }, roles: ["user"] }), false);
  }
});
