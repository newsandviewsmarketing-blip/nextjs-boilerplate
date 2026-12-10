import Link from "next/link";
import styles from "./customer-workspace.module.css";
import CustomerLocationForm from "./CustomerLocationForm";
import { clearCustomerLocation, saveCustomerPreferences } from "./actions";
import { CustomerRegistrationFields } from "../../register/RegistrationDetails";
import FormSubmitButton from "../../components/FormSubmitButton";
import { signOutAction } from "../../auth/actions";
import { redirect } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import { registrationDraftMetadata } from "@/lib/registration-persistence";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { canUseVerifiedCustomerWorkspace, customerSetupDestination, shouldOpenCustomerHome } from "@/lib/customer-workspace";

export const dynamic = "force-dynamic";

export default async function CustomerWorkspacePage({ searchParams }: {
  searchParams: Promise<{ setup?: string; location?: string; preferences?:string }>;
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
  const [{ count, error: appointmentsError }, { data: details, error: detailsError }, { data: location, error: locationError }, { data: customerPreferences, error: preferencesError }] = await Promise.all([
    db.from("vet_appointments").select("id", { count: "exact", head: true })
      .eq("requester_id", identity.userId).in("status", ["requested", "scheduled"]),
    db.from("registration_profile_details").select("category_details").eq("user_id", identity.userId).maybeSingle(),
    db.from("customer_locations").select("latitude,longitude").eq("user_id", identity.userId).maybeSingle(),
    db.from("customer_workspace_preferences").select("customer_type,animal_interest").eq("user_id",identity.userId).maybeSingle(),
  ]);
  const legacyPreferences = identity.profile.primary_role === "user" ? registrationDraftMetadata(user?.user_metadata ?? {}, details?.category_details) : {};
  const preferences: Record<string,unknown> = {...legacyPreferences,...(customerPreferences??{})};
  const animalInterest = typeof preferences.animal_interest === "string" ? preferences.animal_interest : "";

  const area = [identity.profile.city, identity.profile.province].filter(Boolean).join(", ");
  const appointmentSummary = appointmentsError || count === null
    ? "Summary temporarily unavailable"
    : count === 0 ? "No upcoming appointments" : `${count} pending or scheduled`;
  const firstName = identity.profile.full_name?.trim().split(/\s+/)[0];
  const shortcuts = [
    { href: "/dashboard/customer/animals", label: "My animals", detail: "Add and view animal records" },
    { href: "/clinics", label: "Clinics", detail: "Find a clinic or hospital" },
    { href: "/labs", label: "Diagnostic laboratories", detail: "Find public laboratory information" },
    { href: "/marketplace", label: "Marketplace", detail: "Browse and request products" },
  ];

  return <main>
    <SiteHeader />
    <section className={styles.workspace}>
      <div className={`shell ${styles.layout}`}>
        <header className={styles.heading}>
          <div>
            <h1>{firstName ? `Welcome, ${firstName}` : "Your dashboard"}</h1>
            <p>{area || "Add your city to prioritize local veterinarians"}</p>
          </div>
          <div className="card-actions">
            <Link className={styles.settings} href="/dashboard?section=account">Account settings</Link>
            <form action={signOutAction}>
              <button className={styles.settings} type="submit">Sign out</button>
            </form>
          </div>
        </header>
        <div className={styles.overview}>
        <section className={styles.hero} aria-labelledby="customer-title">
          <h2 id="customer-title">Find a veterinarian near you</h2>
          <form action="/vets" className={styles.search}>
            <input type="hidden" name="near" value="1" />
            <label htmlFor="vet-expertise">Name or expertise (optional)</label>
            <div>
              <input id="vet-expertise" name="q" placeholder="e.g. small animals or poultry" />
              <button type="submit" className="button button-primary">Find a vet</button>
            </div>
          </form>
        </section>
        <section className={styles.appointments} aria-labelledby="customer-appointments">
          <h2 id="customer-appointments">Appointments</h2>
          <p>{appointmentSummary}</p>
          <Link className={styles.appointmentLink} href="/dashboard/appointments?view=customer">View appointments <span aria-hidden="true">→</span></Link>
        </section>
        </div>
        <nav className={styles.shortcuts} aria-label="Customer services">
          {shortcuts.map(item => <Link key={item.href} href={item.href}>
            <strong>{item.label}</strong><span>{item.detail}</span><span aria-hidden="true" className={styles.arrow}>→</span>
          </Link>)}
        </nav>
        {params.setup === "details-unavailable" && <p role="alert">Some signup details could not be saved. Check your contact details in Account settings.</p>}
        <details className={styles.account} open={Boolean(params.location||params.preferences)}>
          <summary>Contact details and location</summary>
          <div className={styles.accountBody}>
          <dl>
            <div><dt>Name</dt><dd>{identity.profile.full_name || "Not added"}</dd></div>
            <div><dt>Email</dt><dd>{identity.email}</dd></div>
            <div><dt>Mobile</dt><dd>{identity.profile.phone || "Not added"}</dd></div>
            <div><dt>Location</dt><dd>{area || "Not added"}</dd></div>
            {animalInterest && <div><dt>Animal interests</dt><dd>{animalInterest}</dd></div>}
          </dl>
          <div className="card-actions">
            <Link href="/dashboard?section=account">Edit account details</Link>
            {!isCustomerOnly && <Link href="/dashboard">Switch to provider workspace</Link>}
          </div>
          {user?.email_confirmed_at && <section><h3>Customer preferences</h3>
            {params.preferences==="saved"&&<p role="status">Preferences saved.</p>}{params.preferences==="error"&&<p role="alert">Preferences were not saved. Check your entries and retry.</p>}
            {(preferencesError || (identity.profile.primary_role === "user" && !customerPreferences && detailsError))?<p role="alert">Saved preferences could not be loaded. Try again before editing.</p>:<form action={saveCustomerPreferences} className="backend-form"><div className="form-grid"><CustomerRegistrationFields savedType={typeof preferences.customer_type==="string"?preferences.customer_type:""} savedInterest={animalInterest}/></div><FormSubmitButton pendingLabel="Saving preferences…">Save customer preferences</FormSubmitButton></form>}
          </section>}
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
          </div>
        </details>
      </div>
    </section>
    <SiteFooter />
  </main>;
}
