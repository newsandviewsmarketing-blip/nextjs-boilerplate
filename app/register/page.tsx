import Link from "next/link";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import FormMessage from "../components/FormMessage";
import FormSubmitButton from "../components/FormSubmitButton";
import { requestRegistrationOtpAction } from "../auth/actions";
import { isAllowedSelfRegistrationRole } from "@/lib/auth";
import CompanyRegistrationWizard from "./CompanyRegistrationWizard";
import RegistrationDetails, { PakistanCityField } from "./RegistrationDetails";

const roles = [
  [
    "veterinarian",
    "Registered Veterinarian (DVM / PVMC)",
    "Choose only if you hold a DVM or recognized veterinary qualification. Practice verification requires a valid PVMC record.",
  ],
  [
    "company",
    "Company / Employer",
    "Business profile, products, jobs and company verification.",
  ],
  [
    "candidate",
    "Veterinary Student / Job Seeker",
    "Students and trainees are not shown as licensed veterinary practitioners; use this pathway for career development.",
  ],
  [
    "professional",
    "Livestock / Allied Industry Professional",
    "Nutrition, dairy, livestock, farm management, laboratory, research and technical professionals. This is not a veterinary practice licence.",
  ],
  [
    "laboratory",
    "Diagnostic Laboratory",
    "Laboratory identity, locations, test menu and verification.",
  ],
  [
    "user",
    "Animal Owner / Farmer / Pet Owner",
    "Veterinary services, bookings, animal or farm needs and relevant products.",
  ],
] as const;

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{
    role?: string;
    intent?: string;
    path?: string;
    error?: string;
    message?: string;
  }>;
}) {
  const params = await searchParams;

  const clinicIntent = params.intent === "clinic";

  const selectedRole = clinicIntent
    ? "company"
    : params.role && isAllowedSelfRegistrationRole(params.role)
      ? params.role
      : "";

  const choosingProvider = !selectedRole && params.path === "provider";

  const registrationFields = selectedRole ? <>
    <div className="form-grid">
      <div><label htmlFor="full_name">{clinicIntent?"Clinic owner / authorized representative *":selectedRole === "company"?"Authorized company representative *":"Full name *"}</label><input id="full_name" name="full_name" autoComplete="name" required maxLength={120}/></div>
      <div><label htmlFor="email">{selectedRole === "company" && !clinicIntent ? "Official company email (registration & verification) *" : "Email address *"}</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254}/></div>
      <div><label htmlFor="phone">Phone number</label><input id="phone" name="phone" type="tel" autoComplete="tel" maxLength={35}/></div>
      <PakistanCityField id="city" name="city" label="City / town *" required singleInput={selectedRole === "company" && !clinicIntent}/>
      <RegistrationDetails role={selectedRole} clinic={clinicIntent} key={clinicIntent ? "clinic" : selectedRole}/>
    </div>
    <p className="form-help">{selectedRole === "user" ? "After email verification, add your customer profile photo privately and submit for review." : "After email verification, upload only the private documents requested for your category. They are not shown on public profiles."}</p>
  </> : null;
  const registrationSubmit = <FormSubmitButton pendingLabel="Requesting email...">Send verification email</FormSubmitButton>;

  return (
    <main>
      <SiteHeader />

      <section className="auth-section">
        <div className="shell">
          <div className="section-heading centered">
            <span className="section-kicker">JOIN VETCONNECT</span>

            <h1>Create your account.</h1>

            <p>
              One email and one sign-in. Choose what you want to do first.
            </p>
          </div>

          {!selectedRole && !choosingProvider && <div className="register-grid">
            <article><h2>Find care or services</h2><p>Get to your Customer dashboard to find a vet or clinic and see your own bookings.</p><Link className="button button-primary button-full" href="/register?role=user#registration">Continue as a customer</Link></article>
            <article><h2>Professional, careers or business</h2><p>Make a professional profile, apply for jobs, hire, or offer eligible veterinary services.</p><Link className="button button-primary button-full" href="/register?path=provider">Choose your work area</Link></article>
          </div>}
          {choosingProvider && <section className="section-heading" aria-labelledby="work-options">
            <Link href="/register">Back to registration choices</Link>
            <h2 id="work-options">Choose what you want to do</h2>
            <p>A professional profile or a Careers account does not list you for clinical appointments.</p>
          </section>}
          {choosingProvider && <div className="register-grid">
            {roles.filter(([key]) => key !== "user" && key !== "candidate").map((role, index) => (
              <article key={role[0]}>
                <span>{String(index + 1).padStart(2, "0")}</span>

                <h2>{role[0] === "veterinarian" ? "Veterinarian" : role[0] === "professional" ? "Create a professional profile" : role[0] === "company" ? "Company / HR" : role[1]}</h2>

                <p>{role[0] === "professional" ? "Show your experience and qualifications. No veterinary bookings are enabled from this profile." : role[0] === "company" ? "Manage a business profile, vacancies and hiring." : role[2]}</p>

                <Link
                  className="button button-primary button-full"
                  href={`/register?role=${role[0]}#registration`}
                >
                  {role[0] === "veterinarian" ? "Continue as a veterinarian" : role[0] === "professional" ? "Build my profile" : role[0] === "company" ? "Open company registration" : "Register a diagnostic lab"}
                </Link>
              </article>
            ))}

            <article>
              <span>05</span>

              <h2>Clinic / Veterinary Hospital</h2>

              <p>
                Veterinary clinic, pet clinic, veterinary hospital, farm or
                mobile veterinary service registration.
              </p>

              <Link
                className="button button-primary button-full"
                href="/register?role=company&intent=clinic#registration"
              >
                Register a clinic
              </Link>
            </article>
            <article><span>06</span><h2>Student / Job seeker</h2><p>Build your CV, find internships, or apply for jobs.</p><Link className="button button-primary button-full" href="/register?role=candidate#registration">Continue to Careers</Link></article>
          </div>}

          {selectedRole && <form
            id="registration"
            className="backend-form-card vc-register-specific"
            action={requestRegistrationOtpAction}
          >
            <div className="section-heading">
              <span className="section-kicker">SELECTED REGISTRATION PATHWAY</span>
              <h2>{clinicIntent ? "Clinic / Veterinary Hospital" : roles.find(item=>item[0]===selectedRole)?.[1]} registration</h2>
              <p>{selectedRole === "user" ? "Enter your basic details, then verify your email. You can continue with the same account." : "Enter the details for this pathway, then verify your email."}</p>
              <p><Link href="/register">Change registration purpose</Link></p>
            </div>
            <FormMessage error={params.error} message={params.message}/>
            <p className="form-help"><strong>Registration and verification fee: PKR 0. Free of cost.</strong> No payment is required. After email verification, sign in with the same email to resume your saved application.</p>
            <input type="hidden" name="role" value={selectedRole}/>
            {clinicIntent&&<input type="hidden" name="registration_intent" value="clinic"/>}
            {selectedRole === "company" && !clinicIntent
              ? <CompanyRegistrationWizard submit={registrationSubmit}>{registrationFields}</CompanyRegistrationWizard>
              : <>{registrationFields}{registrationSubmit}</>}
          </form>}

          <p className="center-note">
            Already registered? <Link href="/login">Sign in</Link>
          </p>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
