import Link from "next/link";
import CustomerLocationForm from "./CustomerLocationForm";
import { clearCustomerLocation } from "./actions";
import { redirect } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import { registrationDraftMetadata } from "@/lib/registration-persistence";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canUseVerifiedCustomerWorkspace, customerSetupDestination, shouldOpenCustomerHome } from "@/lib/customer-workspace";

export const dynamic = "force-dynamic";

export default async function CustomerWorkspacePage({ searchParams }: {
  searchParams: Promise<{ setup?: string; location?: string }>;
}) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/customer");
  if (identity.profile?.account_status !== "active") redirect("/dashboard?section=account");

  const isCustomerOnly = shouldOpenCustomerHome(identity);
  const db = await createClient();
  const [{ data: { user } }, params] = await Promise.all([db.auth.getUser(), searchParams]);
  const verifiedCustomer = canUseVerifiedCustomerWorkspace(identity.profile, user?.email_confirmed_at);
  if (identity.profile.primary_role === "user" && !verifiedCustomer) {
    const { data, error } = await db.from("registration_completion_gate")
      .select("review_status,completed_at").eq("user_id", identity.userId).maybeSingle();
    const destination = customerSetupDestination(data, Boolean(error));
    if (destination) redirect(destination);
  }
  const [{ count, error: appointmentsError }, { data: details }, { data: location, error: locationError }] = await Promise.all([
    db.from("vet_appointments").select("id", { count: "exact", head: true })
      .eq("requester_id", identity.userId).in("status", ["requested", "scheduled"]),
    db.from("registration_profile_details").select("category_details").eq("user_id", identity.userId).maybeSingle(),
    db.from("customer_locations").select("latitude,longitude").eq("user_id", identity.userId).maybeSingle(),
  ]);
  const preferences = registrationDraftMetadata(user?.user_metadata ?? {}, details?.category_details);
  const animalInterest = typeof preferences.animal_interest === "string" ? preferences.animal_interest : "";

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
        {params.setup === "details-unavailable" && <p role="alert">Some signup details could not be saved. Check your contact details in Account settings.</p>}
        <section className="backend-form-card" aria-label="Saved contact details">
          <h2>Your contact details</h2>
          <dl>
            <dt>Name</dt><dd>{identity.profile.full_name || "Add your name in Account settings"}</dd>
            <dt>Email</dt><dd>{identity.email}</dd>
            <dt>Mobile</dt><dd>{identity.profile.phone || "Add your mobile in Account settings"}</dd>
            <dt>Location</dt><dd>{[identity.profile.city, identity.profile.province].filter(Boolean).join(", ") || "Add your location in Account settings"}</dd>
            {animalInterest && <><dt>Animal interests</dt><dd>{animalInterest}</dd></>}
          </dl>
          <h3>Optional map location</h3>
          <p>Save your current location privately. Your city remains available as a manual option.</p>
          {params.location === "saved" && <p role="status">Location saved.</p>}
          {params.location === "removed" && <p role="status">Location removed.</p>}
          {params.location === "error" && <p role="alert">The location could not be updated.</p>}
          {locationError ? <p>Map location is temporarily unavailable.</p> : <>
            {location && <>
              <a href={`https://www.google.com/maps/search/?api=1&query=${location.latitude}%2C${location.longitude}`} target="_blank" rel="noreferrer">Open saved location in Google Maps</a>
              <form action={clearCustomerLocation}><button className="button button-secondary" type="submit">Remove saved location</button></form>
            </>}
            <CustomerLocationForm />
          </>}
        </section>
        <div className="feature-columns">
          <article className="backend-form-card"><h2>Find a veterinarian</h2><p>Search the public directory. Only listed availability can be requested.</p><Link className="button button-primary" href="/vets">Find a Vet</Link></article>
          <article className="backend-form-card"><h2>My appointments</h2><p>{appointmentsError || count === null ? "Appointment summary is temporarily unavailable. Open your appointments to retry." : count === 0 ? "No pending or scheduled appointments." : `${count} pending or scheduled appointment${count === 1 ? "" : "s"}.`}</p><Link className="button button-secondary" href="/dashboard/appointments?view=customer">Open my appointments</Link></article>
          <article className="backend-form-card"><h2>Browse products</h2><p>Find products and send an enquiry to the supplier.</p><Link className="button button-secondary" href="/marketplace">Open Marketplace</Link></article>
          <article className="backend-form-card"><h2>Find a clinic</h2><p>Browse reviewed clinics and their listed services.</p><Link className="button button-secondary" href="/clinics">Find a clinic</Link></article>
          <article className="backend-form-card"><h2>My animals</h2><p>Add and view your private animal records.</p><Link className="button button-secondary" href="/dashboard/customer/animals">Open My animals</Link></article>
        </div>
      </div>
    </section>
    <SiteFooter />
  </main>;
}
