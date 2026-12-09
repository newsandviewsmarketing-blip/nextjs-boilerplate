import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function CompanyAccessPage() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/company");

  const isCompany = identity.profile?.primary_role === "company";
  const supabase = await createClient();
  const { data: gate, error } = isCompany
    ? await supabase.from("registration_completion_gate")
      .select("completed_at,review_status,registration_intent")
      .eq("user_id", identity.userId).maybeSingle()
    : { data: null, error: null };

  if (!error && gate?.registration_intent === "clinic") redirect("/dashboard/clinics");
  if (!error && gate && gate.review_status !== "approved") {
    redirect(gate.completed_at ? "/register/status" : "/register/complete");
  }

  return <main className="auth-section">
    <div className="shell">
      <section className="backend-form-card">
        <h1>Company workspace access</h1>
        <p>{error
          ? "We could not load your company application status. Please try again."
          : isCompany
            ? "Your company workspace is awaiting membership activation. Contact VetConnect support if you have already received approval."
            : "There is no active company workspace linked to this account. If you used a company email, sign in with that email. To use this same account, ask your company administrator or VetConnect support to link your membership."}</p>
        <Link className="button button-primary" href="/dashboard/company">Check company access</Link>
        <Link className="button button-secondary" href="/dashboard?section=account">Account settings</Link>
      </section>
    </div>
  </main>;
}
