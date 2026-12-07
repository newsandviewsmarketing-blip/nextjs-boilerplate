// Home routing does not grant a role or change an existing registration.
type Member = {
  profile: { primary_role: string; account_status: string } | null;
  roles: readonly string[];
};
type Gate = { review_status: string; completed_at: string | null };

export function shouldOpenCustomerHome(identity: Member, section?: string) {
  return section !== "account" &&
    identity.profile?.account_status === "active" &&
    identity.profile.primary_role === "user" &&
    identity.roles.every(role => role === "user");
}

export function canUseVerifiedCustomerWorkspace(
  profile: Member["profile"],
  emailConfirmedAt: string | null | undefined,
) {
  return Boolean(emailConfirmedAt && profile?.primary_role === "user" &&
    profile.account_status === "active");
}

export function customerSetupDestination(gate: Gate | null, readFailed = false) {
  if (readFailed) return "/dashboard?section=account&error=Registration%20status%20is%20temporarily%20unavailable.";
  // Legacy members without a registration review keep their existing access.
  if (!gate || gate.review_status === "approved") return null;
  return gate.review_status === "pending" && gate.completed_at
    ? "/register/status"
    : "/register/complete";
}
