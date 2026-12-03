"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getEffectiveAdminPermission } from "@/lib/admin";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function reviewNonclinicalProfileExceptionAction(formData: FormData) {
  const userId = String(formData.get("user_id") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  if (!uuid.test(userId)) redirect("/admin/users?error=Invalid%20account");
  const path = `/admin/users/${userId}`;
  const identity = await getCurrentIdentity();
  if (!identity) redirect(`/login?next=${encodeURIComponent(path)}`);
  if (identity.profile?.account_status !== "active" || identity.userId === userId ||
      !(await getEffectiveAdminPermission(identity,"profiles.nonclinical_exception"))) {
    redirect("/dashboard?error=Nonclinical%20exception%20permission%20required");
  }
  if (!["approved","revoked"].includes(decision) || reason.length < 25 || reason.length > 1500) {
    redirect(`${path}?error=${encodeURIComponent("Select a decision and add a 25–1500 character review reason.")}`);
  }
  const db = await createClient();
  const { data, error } = await db.rpc("review_nonclinical_profile_exception",{
    p_user_id:userId,p_decision:decision,p_reason:reason,
  });
  if (error || data !== decision) {
    redirect(`${path}?error=${encodeURIComponent("No exception was recorded. Confirm your permission and the profile’s eligibility, then try again.")}`);
  }
  revalidatePath(path);
  revalidatePath("/professionals");
  revalidatePath("/sitemap.xml");
  revalidatePath("/");
  redirect(`${path}?message=${encodeURIComponent(decision==="approved"
    ? "Non-clinical professional listing approved and audit recorded."
    : "Non-clinical exception revoked and audit recorded.")}`);
}
