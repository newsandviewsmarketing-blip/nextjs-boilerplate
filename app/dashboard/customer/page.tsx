import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import { getCurrentIdentity } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function CustomerWorkspacePage() {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/customer");
  if (identity.profile?.account_status !== "active") redirect("/dashboard");

  const isCustomerOnly = identity.profile.primary_role === "user" &&
    !identity.roles.some(role => role !== "user");

  return <main>
    <SiteHeader />
    <section className="section">
      <div className="shell">
        <div className="section-heading">
          <span className="section-kicker">CUSTOMER WORKSPACE</span>
          <h1>Find care for your animals.</h1>
          <p>You are using your existing VetConnect account as a customer.</p>
          <Link href="/dashboard">{isCustomerOnly ? "Back to My VetConnect" : "Back to your account and provider tools"}</Link>
        </div>
        <div className="feature-columns">
          <article className="backend-form-card"><h2>Find a veterinarian</h2><p>Search the public directory. Only listed availability can be requested.</p><Link className="button button-primary" href="/vets">Find a Vet</Link></article>
          <article className="backend-form-card"><h2>My appointments</h2><p>See the requests you made as a customer.</p><Link className="button button-secondary" href="/dashboard/appointments?view=customer">Open my appointments</Link></article>
          {process.env.VETCONNECT_CLINICAL_PILOT === "true" && <article className="backend-form-card"><h2>My animals</h2><p>Open the private animal pilot when it is available.</p><Link className="button button-secondary" href="/dashboard/clinical">Open My animals</Link></article>}
        </div>
      </div>
    </section>
    <SiteFooter />
  </main>;
}
