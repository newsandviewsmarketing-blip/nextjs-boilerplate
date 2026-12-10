import { registrationDraftMetadata } from "@/lib/registration-persistence";
import { signOutAction } from "../../auth/actions";
import { saveCustomerRegistrationDraftAction, saveRegistrationProfileDraftAction, replaceVeterinarianRegistrationDraftAction } from "./actions";
import { canUseVerifiedCustomerWorkspace } from "@/lib/customer-workspace";
import { redirect } from "next/navigation";
import RegistrationDetails, { CustomerRegistrationFields, PakistanCityField } from "../RegistrationDetails";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import FormMessage from "../../components/FormMessage";
import RegistrationEvidenceForm from "./RegistrationEvidenceForm";
import { createClient } from "@/lib/supabase/server";
import { registrationEvidenceRequirements } from "@/lib/registration-evidence";

export default async function CompleteRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/register/complete");

  const { data: profile, error: profileError } = await supabase
    .from("profiles").select("primary_role,account_status").eq("id", auth.user.id).maybeSingle();
  const role = profile?.primary_role ?? "";
  if (!profileError && canUseVerifiedCustomerWorkspace(profile, auth.user.email_confirmed_at)) {
    if (params.error) redirect("/dashboard/customer?setup=details-unavailable");
    redirect("/dashboard/customer");
  }
  const { data: gate, error: gateError } = await supabase.from("registration_completion_gate")
    .select("registration_intent, student_track, completed_at, submitted_at, review_status").eq("user_id", auth.user.id).maybeSingle();
  const requirements = registrationEvidenceRequirements(role, gate?.registration_intent ?? "", gate?.student_track ?? "");
  const existing = await supabase.from("registration_evidence")
    .select("document_type,original_filename,verification_status,created_at").eq("user_id", auth.user.id).order("created_at", { ascending: false });
  if (!profileError && !gateError && gate?.review_status === "approved") redirect(role === "company" ? (gate?.registration_intent === "clinic" ? "/dashboard/clinics" : "/dashboard/company") : role==="laboratory"?"/dashboard/laboratory":"/dashboard");
  if (!profileError && !gateError && gate?.completed_at && gate?.submitted_at && gate?.review_status === "pending") redirect("/register/status");

  const details = await supabase.from("registration_profile_details").select("category_details").eq("user_id",auth.user.id).maybeSingle();
  const savedMetadata = registrationDraftMetadata(auth.user.user_metadata,details.data?.category_details);
  const registrationReady = Boolean(profile?.account_status === "active" && gate && !profileError && !gateError && !existing.error && !details.error);
  return (
    <main>
      <SiteHeader />
      <section className="auth-section">
        <div className="shell">
          <div className="backend-form-card vc-register-specific">
            <div className="section-heading">
              <span className="section-kicker">{role === "user" ? "CUSTOMER SETUP" : "IDENTITY AND CREDENTIAL CHECK"}</span>
              <h1>{role === "user" ? "Finish your customer setup" : "Complete your registration"}</h1>
              <p>{role === "user" ? "You are signed in. Check your customer details, then add your profile photo and submit for review." : role === "company" ? "Your company registration is saved as a private application. Complete the required business evidence below. Your management workspace becomes available after approval and company membership activation." : "Upload the documents required for your selected category. Files are saved privately as you upload them. Nothing becomes public until an administrator approves your application."}</p>
            </div>
            <FormMessage error={!registrationReady ? "Registration completion is temporarily unavailable. Please contact VetConnect support, then sign in with the same email to continue. Do not upload identity documents until this step is available." : params.error} />
            {registrationReady && ["veterinarian", "candidate", "professional"].includes(role) && <form action={saveRegistrationProfileDraftAction} className="backend-form-card">
              <h2>Saved professional experience</h2>
              <p>Review or update these details before submitting. Use Save draft to keep changes with your verified account.</p>
              {params.message && <p role="status">{params.message}</p>}
              <div className="form-grid">
                {[ ["experience_years", "Years of experience"], ["current_designation", "Current designation / role"], ["current_workplace", "Current workplace / institution"] ].map(([name,label]) => <div key={name}><label htmlFor={name}>{label}</label><input id={name} name={name} type={name === "experience_years" ? "number" : "text"} min={name === "experience_years" ? 0 : undefined} max={name === "experience_years" ? 80 : undefined} maxLength={180} defaultValue={String(savedMetadata[name] ?? "")} /></div>)}
                {role==="veterinarian" && <div><label htmlFor="saved-pvmc-number">PVMC practitioner number</label><input id="saved-pvmc-number" name="pvmc_number" maxLength={70} defaultValue={String(savedMetadata.pvmc_number??"")} /><label className="checkbox-line"><input type="checkbox" name="pvmc_number_pending" value="true" defaultChecked={savedMetadata.pvmc_number_pending==="true"} />Number not yet available; keep as draft</label><label className="checkbox-line"><input type="checkbox" name="pvmc_declaration" value="true"/>I confirm the accuracy of my current PVMC registration number and authorize independent verification.</label></div>}
                <div><label htmlFor="professional_summary">Professional summary</label><textarea id="professional_summary" name="professional_summary" maxLength={250} defaultValue={String(savedMetadata.professional_summary ?? "")} /></div>
              </div>
              <button type="submit" className="button button-primary">Save professional draft</button>
            </form>}
            {registrationReady && role === "veterinarian" && <details className="backend-form-card" open={!savedMetadata.qualifications||!savedMetadata.institution||!Array.isArray(savedMetadata.practice_areas)||savedMetadata.practice_areas.length===0}>
              <summary>Review or correct veterinary registration details</summary>
              <p>Saved qualification: {String(savedMetadata.qualifications??"Not saved")} · Institution: {String(savedMetadata.institution??"Not saved")}</p>
              <p>Saved practice areas: {Array.isArray(savedMetadata.practice_areas)?savedMetadata.practice_areas.join(", "):"Not saved"}</p>
              <p>Use this recovery form only if the original details are missing or incorrect. Re-enter the complete corrected qualification, additional degrees, location and practice areas. Existing professional education history is not deleted.</p>
              <form action={replaceVeterinarianRegistrationDraftAction} className="backend-form">
                <div className="form-grid"><PakistanCityField id="repair-city" name="city" label="City / town *" required/><RegistrationDetails role="veterinarian"/></div>
                <label className="checkbox-line"><input type="checkbox" name="confirm_replacement" value="true" required/>Replace my saved registration draft with these corrected details.</label>
                <button className="button button-primary" type="submit">Save corrected veterinary draft</button>
              </form>
            </details>}
            {registrationReady && role === "user" && <form action={saveCustomerRegistrationDraftAction} className="backend-form-card">
              <h2>1. Check your customer details</h2>
              {params.message && <p role="status">{params.message}</p>}
              <div className="form-grid">
                <CustomerRegistrationFields
                  savedType={String(savedMetadata.customer_type ?? "")}
                  savedInterest={String(savedMetadata.animal_interest ?? "")}
                />
              </div>
              <button type="submit" className="button button-secondary">Save customer details</button>
            </form>}
            {registrationReady && <section aria-label={role === "user" ? "Photo and submission" : "Registration evidence"}>
              {role === "user" && <><h2>2. Add your photo and submit</h2><p>For customer registration, only your profile photo is requested. No CNIC or professional documents are required.</p></>}
              <RegistrationEvidenceForm requirements={requirements} saved={existing.data ?? []} />
            </section>}
            {role !== "user" && <p className="form-help">Your submitted qualifications and business credentials are kept private for category verification. Do not submit another person’s documents.</p>}
            {["candidate","professional","veterinarian"].includes(role)&&<p><a className="button button-primary" href="/career">Continue with your private CV and job interests</a></p>}
            <LinkBack />
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}

function LinkBack() {
  return <form action={signOutAction} className="center-note"><button type="submit" className="button button-secondary">Sign out</button></form>;
}
