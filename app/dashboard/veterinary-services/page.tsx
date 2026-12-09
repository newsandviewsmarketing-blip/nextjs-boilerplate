import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import WorkspaceClock from "@/app/components/WorkspaceClock";
import { savePracticeIntent } from "./actions";
import ServiceCatalog from "./ServiceCatalog";

export const dynamic = "force-dynamic";

export default async function VeterinaryServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string; service_status?: string; step?: string }>;
}) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/veterinary-services");
  if (!identity.roles.includes("veterinarian") || identity.profile?.account_status !== "active") redirect("/dashboard");
  const db = await createClient();
  const [intent, profile] = await Promise.all([
    db.rpc("get_my_vet_practice_intent"),
    db.from("veterinarian_profiles")
      .select("verification_status,pvmc_verification_status,pvmc_number")
      .eq("user_id", identity.userId)
      .maybeSingle(),
  ]);
  const { result, service_status, step: requestedStep } = await searchParams;
  const preferenceAvailable = !intent.error && typeof intent.data === "boolean";
  const offersServices = preferenceAvailable && intent.data === true;
  const credentialsApproved = profile.data?.verification_status === "approved"
    && profile.data.pvmc_verification_status === "approved"
    && Boolean(profile.data.pvmc_number?.trim());
  const route = "/dashboard/veterinary-services";
  const steps = [
    ["choice", "1. Service preference"],
    ["services", "2. Services and prices"],
    ["schedule", "3. Availability and appointments"],
  ] as const;
  const candidateStep = requestedStep ?? (service_status ? "services" : "choice");
  const step = offersServices && steps.some(([id]) => id === candidateStep) ? candidateStep : "choice";
  const region = [identity.profile.city, identity.profile.district, identity.profile.province]
    .filter((part): part is string => Boolean(part));
  return (
    <main className="section">
      <div className="shell">
        <nav aria-label="Workspace navigation"><Link href="/dashboard">Back to my dashboard</Link></nav>
        <div className="section-heading">
          <h1>My veterinary services</h1>
          <p>Choose whether people can find you for veterinary services. Your career profile and PVMC review are separate.</p>
          <WorkspaceClock />
        </div>
        {result === "saved" && <p role="status">Your service preference was saved.</p>}
        {result === "error" && <p role="alert">Your preference could not be saved. Existing settings are unchanged.</p>}
        {offersServices && <nav aria-label="Veterinary service setup steps" className="card-actions">
          {steps.map(([id, label]) => <Link key={id} className="button button-secondary" href={`${route}?step=${id}`} aria-current={step === id ? "step" : undefined}>{label}</Link>)}
        </nav>}
        {step === "choice" && <section className="backend-form-card" aria-labelledby="practice-preference">
          <h2 id="practice-preference">How should people find you?</h2>
          {!preferenceAvailable ? <p role="status">Service settings are temporarily unavailable.</p> :
            <form className="backend-form" action={savePracticeIntent}>
              <fieldset>
                <legend>Offer veterinary services to the public?</legend>
                <label><input type="radio" name="offers_services" value="yes" defaultChecked={offersServices} required /> Yes, set up veterinary services</label>
                <label><input type="radio" name="offers_services" value="no" defaultChecked={!offersServices} required /> No, keep my professional profile only</label>
              </fieldset>
              <p>Turning this off removes your personal veterinary listing and new requests once this release is installed. It does not cancel existing appointments, delete your credential record, or change clinic ownership.</p>
              <button type="submit" className="button button-primary">Save service preference</button>
            </form>
          }
          <p><Link href="/dashboard/professional">Manage my professional profile</Link></p>
        </section>}
        {step === "services" && <section className="backend-form-card" aria-labelledby="practice-location">
          <h2 id="practice-location">Service area and verification</h2>
          <p>Service area from your profile: {[...new Set(region)].join(", ") || "Not set"}. <Link href="/dashboard#account-settings">Edit your location and PVMC details</Link>.</p>
          {profile.error ? <p role="alert">Verification status is temporarily unavailable.</p> :
            credentialsApproved ? <p>Profile and PVMC checks are approved. Public availability depends on your active service and booking settings.</p> :
              <p>You can prepare your services. Public clinical access requires approval of both your profile and your PVMC registration.</p>}
          <ServiceCatalog status={service_status} />
          <p><Link className="button button-secondary" href={`${route}?step=schedule`}>Next: availability and appointments</Link></p>
        </section>}
        {step === "schedule" && <section className="backend-form-card" aria-labelledby="practice-setup">
          <h2 id="practice-setup">Availability and appointments</h2>
          {!credentialsApproved && <p>Online availability settings open after profile and PVMC approval. Your existing clinic workspace and appointment history remain available according to their permissions.</p>}
          <ul>
            {credentialsApproved && <li><Link href="/dashboard/consultation">Online availability, consultation fee and weekly hours</Link></li>}
            <li><Link href="/dashboard/clinics">Clinic workspace: services, fees and practice hours</Link></li>
            <li><Link href="/dashboard/appointments">Appointment requests and calendar (Pakistan time)</Link></li>
          </ul>
        </section>}
      </div>
    </main>
  );
}
