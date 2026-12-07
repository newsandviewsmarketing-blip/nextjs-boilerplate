import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { customerSetupDestination, shouldOpenCustomerHome } from "@/lib/customer-workspace";

export const dynamic = "force-dynamic";

export default async function CustomerWorkspacePage() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/customer");
  if (identity.profile?.account_status !== "active") redirect("/dashboard?section=account");

  const isCustomerOnly = shouldOpenCustomerHome(identity);
  const db = await createClient();
  if (identity.profile.primary_role === "user") {
    const { data, error } = await db.from("registration_completion_gate")
      .select("review_status,completed_at").eq("user_id", identity.userId).maybeSingle();
    const destination = customerSetupDestination(data, Boolean(error));
    if (destination) redirect(destination);
  }
  const { count, error: appointmentsError } = await db.from("vet_appointments")
    .select("id", { count: "exact", head: true })
    .eq("requester_id", identity.userId).in("status", ["requested", "scheduled"]);

  return <main>
    <SiteHeader />
    <section className="section">
      <div className="shell">
        <div className="section-heading">
          <span className="section-kicker">CUSTOMER WORKSPACE</span>
          <h1>Find care for your animals.</h1>
          <p>You are using your existing VetConnect account as a customer.</p>
          <div className="card-actions"><Link className="button button-secondary" href="/dashboard?section=account">Account settings</Link>{!isCustomerOnly && <Link className="button button-primary" href="/dashboard">Switch to provider workspace</Link>}</div>
        </div>
        <div className="feature-columns">
          <article className="backend-form-card"><h2>Find a veterinarian</h2><p>Search the public directory. Only listed availability can be requested.</p><Link className="button button-primary" href="/vets">Find a Vet</Link></article>
          <article className="backend-form-card"><h2>My appointments</h2><p>{appointmentsError || count === null ? "Appointment summary is temporarily unavailable. Open your appointments to retry." : count === 0 ? "No pending or scheduled appointments." : `${count} pending or scheduled appointment${count === 1 ? "" : "s"}.`}</p><Link className="button button-secondary" href="/dashboard/appointments?view=customer">Open my appointments</Link></article>
          <article className="backend-form-card"><h2>Find a clinic</h2><p>Browse reviewed clinics and their listed services.</p><Link className="button button-secondary" href="/clinics">Find a clinic</Link></article>
          {process.env.VETCONNECT_CLINICAL_PILOT === "true" ? <article className="backend-form-card"><h2>My animals</h2><p>Manage your private animal records.</p><Link className="button button-secondary" href="/dashboard/clinical">Open My animals</Link></article> : <article className="backend-form-card"><h2>My animals</h2><p>Animal records are not enabled for this workspace yet.</p><span>Not available yet</span></article>}
        </div>
      </div>
    </section>
    <SiteFooter />
  </main>;
}
