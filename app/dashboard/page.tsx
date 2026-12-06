import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "../components/SiteHeader";
import SiteFooter from "../components/SiteFooter";
import FormMessage from "../components/FormMessage";
import CareerWorkspaceFrame from "@/app/components/CareerWorkspaceFrame";
import FormSubmitButton from "../components/FormSubmitButton";
import PakistanLocationFields from "../components/PakistanLocationFields";
import VeterinaryProfileFields from "../components/VeterinaryProfileFields";
import { signOutAction } from "../auth/actions";
import { updateProfileAction } from "./actions";
import { getCurrentIdentity, isAdminRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { shouldOpenCustomerHome } from "@/lib/customer-workspace";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

const companyRoleOptions = [
  ["manufacturer", "Manufacturer"],
  ["principal", "Principal"],
  ["importer", "Importer"],
  ["distributor", "Distributor"],
  ["marketer", "Marketer"],
  ["indentor", "Indentor"],
  ["registration_holder", "Registration Holder"],
  ["service_provider", "Service Provider"],
] as const;

const sectorOptions = [
  "Poultry",
  "Livestock",
  "Dairy",
  "Pets / Companion Animals",
  "Equine",
  "Aquaculture / Fisheries",
  "Feed / Nutrition",
  "Diagnostics / Laboratory",
  "Biosecurity",
  "Equipment / Technology",
  "One Health",
] as const;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string; section?: string }>;
}) {
  const params = await searchParams;
  if (!isSupabaseConfigured()) {
    return (
      <main>
        <SiteHeader />
        <section className="auth-section">
          <div className="single-form-shell">
            <div className="backend-form-card">
              <span className="section-kicker">BACKEND SETUP</span>
              <h1>Connect the VetConnect database.</h1>
              <p>
                Add the Supabase environment variables and run the included
                migration before accounts can be used.
              </p>
              <Link className="button button-primary" href="/">
                Return home
              </Link>
            </div>
          </div>
        </section>
        <SiteFooter />
      </main>
    );
  }

  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard");
  if (!params.error && !params.message && shouldOpenCustomerHome(identity, params.section)) redirect("/dashboard/customer");
  const supabase = await createClient();
  const role = identity.profile?.primary_role ?? identity.roles[0] ?? "user";
  const isAdmin = identity.roles.some(isAdminRole);
  let specialistProfile: Record<string, unknown> | null = null;
  let companyRoleRows: { role_type: string; details: string }[] = [];
  let companySectorRows: { sector: string }[] = [];

  if (role === "veterinarian") {
    const { data } = await supabase
      .from("veterinarian_profiles")
      .select("*")
      .eq("user_id", identity.userId)
      .maybeSingle();
    specialistProfile = data;
  } else if (role === "company") {
    const [{ data }, { data: roles }, { data: sectors }] = await Promise.all([
      supabase.from("company_profiles").select("*").eq("user_id", identity.userId).maybeSingle(),
      supabase.from("company_roles").select("role_type, details").eq("company_user_id", identity.userId).eq("is_active", true),
      supabase.from("company_sectors").select("sector").eq("company_user_id", identity.userId),
    ]);
    specialistProfile = data;
    companyRoleRows = roles ?? [];
    companySectorRows = sectors ?? [];
  } else if (role === "professional" || role === "candidate") {
    const { data } = await supabase
      .from("professional_profiles")
      .select("*")
      .eq("user_id", identity.userId)
      .maybeSingle();
    specialistProfile = data;
  } else if (role === "laboratory") {
    const { data } = await supabase
      .from("laboratories")
      .select("*")
      .eq("owner_id", identity.userId)
      .maybeSingle();
    specialistProfile = data;
  }

  const portrait=(["veterinarian","professional","candidate"].includes(role))
    ? await supabase.from("professional_profiles")
      .select("image_url").eq("user_id",identity.userId).maybeSingle()
    : null;

  // One identity can hold personal career records, approved company memberships and
  // administrative permissions. Read only the current user's authorized records.
  const canUseCareer=identity.roles.some(item=>["veterinarian","professional","candidate"].includes(item));
  const [companyWorkspaceResult,personalApplicationsResult]=await Promise.all([
    supabase.rpc("get_my_company_workspaces"),
    canUseCareer
      ? supabase.from("job_applications").select("id",{count:"exact",head:true}).eq("candidate_user_id",identity.userId)
      : Promise.resolve({count:null,error:null}),
  ]);
  type LinkedCompany={company_id:string;canonical_name:string;member_role:string;designation:string|null;company_verification_status:string};
  const linkedCompanies=companyWorkspaceResult.error?[]:(companyWorkspaceResult.data??[]) as LinkedCompany[];
  const personalApplicationCount=personalApplicationsResult.error?null:personalApplicationsResult.count;
  const hasOwnWorkspaces=canUseCareer||linkedCompanies.length>0||isAdmin||role==="company";

  return (
    <CareerWorkspaceFrame
      active="account" module="account"
      name={identity.profile?.full_name||identity.email}
      photoUrl={portrait?.data?.image_url??(role==='company'?String(specialistProfile?.logo_url??''):null)}
      headline={role==="veterinarian"?"Veterinarian":role==="company"?"Company account":role==="laboratory"?"Laboratory account":role==="candidate"?"Student / job seeker":isAdmin?"Platform administration":role==="user"?"Member account":"Professional account"}
      location={[identity.profile?.city,identity.profile?.province].filter(Boolean).join(", ")}
      title="Manage your account details."
      description="One place for identity and contact information. Your clinics, jobs and company relationships remain connected but separate.">
      <div className="vcx-account-summary">
        <span>Account: <b>{identity.profile?.account_status??"active"}</b></span>
        <span>Account role: <b>{String(role).replaceAll("_"," ")}</b></span>
        
        <form action={signOutAction}><button className="vcx-button vcx-button-outline" type="submit">Sign out</button></form>
      </div>
      {process.env.CONSULTATION_CALLS_TEST_MODE==="true"&&<Link href="/dashboard/consultation/history">Consultation requests and history</Link>}

      {hasOwnWorkspaces&&<section className="backend-form-card vcx-account-card" aria-labelledby="my-connected-workspaces">
        <div className="section-heading">
          <span className="section-kicker">MY VETCONNECT</span>
          <h2 id="my-connected-workspaces">My connected workspaces</h2>
          <p>One account, separate personal and organization records. Each destination checks your permissions before showing private data.</p>
        </div>
        <div className="workspace-record-list">
          {canUseCareer&&<article>
            <div><h3>Personal career and applications</h3>
              <p>{personalApplicationCount===null?"Applications count unavailable":`${personalApplicationCount} applications submitted through VetConnect`}. Your CV, job interests and applications belong to your personal account.</p>
            </div>
            <Link className="button button-secondary" href="/dashboard/career">My applications</Link>
          </article>}
          {linkedCompanies.map(company=><article key={company.company_id}>
            <div><h3>{company.canonical_name}</h3>
              <p>{company.designation||company.member_role} · {company.company_verification_status}. Company jobs and applicants remain separate from your personal career activity.</p>
            </div>
            <Link className="button button-secondary" href={`/dashboard/company?company=${encodeURIComponent(company.company_id)}`}>Manage company</Link>
          </article>)}
          {role==="company"&&linkedCompanies.length===0&&<article>
            <div><h3>Company registration</h3><p>No approved company workspace is assigned yet. Continue your existing private registration rather than creating a duplicate company.</p></div>
            <Link className="button button-secondary" href="/register/status">Registration status</Link>
          </article>}
          {isAdmin&&<article>
            <div><h3>VetConnect administration</h3><p>Review and manage platform records with your assigned staff permissions. These actions are separate from your personal and company activity.</p></div>
            <Link className="button button-secondary" href="/admin">Admin workspace</Link>
          </article>}
        </div>
        {companyWorkspaceResult.error&&<p role="status" className="form-help">Company membership information is temporarily unavailable. Your existing records are unchanged.</p>}
      </section>}
      <section className="backend-form-card vcx-account-card" aria-labelledby="member-operations">
        <h2 id="member-operations">My activities</h2>
        <p>Open your connected workspaces to manage your records. Availability and commercial activity depend on your approved services and permissions.</p>
        <div className="workspace-record-list">
          {process.env.VETCONNECT_CLINICAL_PILOT === "true" && <article><div><h3>Animal health</h3><p>Register and view your animals.</p></div><Link className="button button-secondary" href="/dashboard/clinical">My animals</Link></article>}
          <article><div><h3>Use VetConnect as a customer</h3><p>Find care and view the requests you made, without leaving this account.</p></div><Link className="button button-secondary" href="/dashboard/customer">Open Customer workspace</Link></article>
          {role !== "user" && <article><div><h3>Provider appointments</h3><p>Open your professional appointment workspace.</p></div><Link className="button button-secondary" href="/dashboard/appointments">Open appointments</Link></article>}
          {canUseCareer&&<article><div><h3>My professional profile</h3><p>Photo, expertise, education, credentials and career details.</p></div><Link className="button button-secondary" href="/dashboard/professional">Manage profile</Link></article>}
          {identity.roles.some(item=>["veterinarian","professional","company"].includes(item))&&<article><div><h3>Clinics, services and appointments</h3><p>Manage clinic bookings and open the veterinarian appointment inbox.</p></div><div className="card-actions"><Link className="button button-secondary" href="/dashboard/clinics">Clinic workspace</Link></div></article>}
          {identity.roles.includes("veterinarian")&&<article><div><h3>My veterinary services</h3><p>Choose whether to offer veterinary services. Set up your practice separately from your career profile.</p></div><Link className="button button-secondary" href="/dashboard/veterinary-services">Manage veterinary services</Link></article>}

        </div>
      </section>
      <section className="backend-form-card vcx-account-card">
        <FormMessage {...params} />
            <form id="account-settings" className="backend-form-card vc-review-target" action={updateProfileAction}>
              <div className="section-heading">
                <span className="section-kicker">PROFILE</span>
                <h2>Manage your account details.</h2>
                <p>
                  Saved information is protected by account-level database
                  policies.
                </p>
              </div>
              <div className="vcx-account-section-heading">
                <strong>Identity and contact</strong>
                <p>These details belong to your personal account and are reused by connected professional and clinic workspaces.</p>
              </div>
              <div className="form-grid">
                <div>
                  <label htmlFor="full_name">Full name</label>
                  <input
                    id="full_name"
                    name="full_name"
                    defaultValue={identity.profile?.full_name ?? ""}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="phone">Phone</label>
                  <input
                    id="phone"
                    name="phone"
                    defaultValue={identity.profile?.phone ?? ""}
                  />
                </div>
                <PakistanLocationFields
                  defaultProvince={String(identity.profile?.province ?? specialistProfile?.province ?? "")}
                  defaultDistrict={String(identity.profile?.district ?? specialistProfile?.district ?? "")}
                  defaultTehsil={String(identity.profile?.tehsil ?? specialistProfile?.tehsil ?? "")}
                  defaultCity={String(identity.profile?.city ?? specialistProfile?.city ?? "")}
                />
              </div>
              <details className="vcx-account-details" open={role==="company"||role==="laboratory"||(role==="veterinarian"&&!String(specialistProfile?.pvmc_number??"").trim())}>
                <summary><strong>{role==="veterinarian"?"Veterinary profession & PVMC":role==="company"?"Company account information":role==="laboratory"?"Laboratory account information":"Professional extras"}</strong><small>Optional and role-specific information · click to expand</small></summary>
                <div className="form-grid">
                {role === "veterinarian" && (
                  <>
                    <div>
                      <label htmlFor="pvmc_number">
                        PVMC registration number
                      </label>
                      <input
                        id="pvmc_number"
                        name="pvmc_number"
                        defaultValue={String(
                          specialistProfile?.pvmc_number ?? "",
                        )}
                      />
                    </div>
                    <div>
                      <label htmlFor="qualifications">Qualifications</label>
                      <input
                        id="qualifications"
                        name="qualifications"
                        defaultValue={String(
                          specialistProfile?.qualifications ?? "",
                        )}
                      />
                    </div>

                    <div>
                      <label htmlFor="years_experience">
                        Years of experience
                      </label>
                      <input
                        id="years_experience"
                        name="years_experience"
                        type="number"
                        min="0"
                        defaultValue={String(
                          specialistProfile?.years_experience ?? 0,
                        )}
                      />
                    </div>
                    <VeterinaryProfileFields
                      defaultSector={String(specialistProfile?.veterinary_sector ?? "")}
                      defaultSpecialization={String(specialistProfile?.specialization ?? "")}
                      defaultServices={Array.isArray(specialistProfile?.services) ? specialistProfile.services.map(String) : []}
                    />
                  </>
                )}
                {role === "company" && (
                  <>
                    <div>
                      <label htmlFor="company_name">Company name</label>
                      <input
                        id="company_name"
                        name="company_name"
                        defaultValue={String(
                          specialistProfile?.company_name ?? "",
                        )}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="business_type">Business type</label>
                      <input
                        id="business_type"
                        name="business_type"
                        defaultValue={String(
                          specialistProfile?.business_type ?? "",
                        )}
                      />
                    </div>
                    <div className="form-span-2">
                      <label>Company roles and role details</label>
                      <div className="role-check-grid">
                        {companyRoleOptions.map(([value, label]) => {
                          const saved = companyRoleRows.find((item) => item.role_type === value);
                          return (
                            <div className="role-check-row" key={value}>
                              <label>
                                <input type="checkbox" name="company_roles" value={value} defaultChecked={Boolean(saved)} />
                                {label}
                              </label>
                              <input name={`role_details_${value}`} defaultValue={saved?.details ?? ""} placeholder={`What does the company do as ${label.toLowerCase()}?`} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="company_sectors">Sector coverage</label>
                      <select id="company_sectors" name="company_sectors" multiple defaultValue={companySectorRows.map((item) => item.sector)}>
                        {sectorOptions.map((sector) => <option key={sector}>{sector}</option>)}
                      </select>
                      <p className="form-help">Use Ctrl or Command to select more than one sector.</p>
                    </div>
                    <div>
                      <label htmlFor="registration_number">
                        NTN / registration number
                      </label>
                      <input
                        id="registration_number"
                        name="registration_number"
                        defaultValue={String(
                          specialistProfile?.registration_number ?? "",
                        )}
                      />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="address">Business address</label>
                      <input
                        id="address"
                        name="address"
                        defaultValue={String(specialistProfile?.address ?? "")}
                      />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="description">Company description</label>
                      <textarea
                        id="description"
                        name="description"
                        defaultValue={String(
                          specialistProfile?.description ?? "",
                        )}
                      />
                    </div>
                    <div>
                      <label htmlFor="website">Website</label>
                      <input
                        id="website"
                        name="website"
                        type="url"
                        defaultValue={String(specialistProfile?.website ?? "")}
                      />
                    </div>
                    <div>
                      <label htmlFor="contact_email">Public contact email</label>
                      <input
                        id="contact_email"
                        name="contact_email"
                        type="email"
                        defaultValue={String(
                          specialistProfile?.contact_email ?? "",
                        )}
                      />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="logo_url">Public logo URL</label>
                      <input
                        id="logo_url"
                        name="logo_url"
                        type="url"
                        defaultValue={String(specialistProfile?.logo_url ?? "")}
                      />
                    </div>
                  </>
                )}
                {(role === "professional" || role === "candidate") && (
                  <>
                    <div>
                      <label htmlFor="professional_type">Professional type</label>
                      <input id="professional_type" name="professional_type" defaultValue={String(specialistProfile?.professional_type ?? (role === "candidate" ? "Student / Job Seeker" : "Animal Health Professional"))} />
                    </div>
                    <div>
                      <label htmlFor="headline">Professional headline</label>
                      <input id="headline" name="headline" defaultValue={String(specialistProfile?.headline ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="current_position">Current position</label>
                      <input id="current_position" name="current_position" defaultValue={String(specialistProfile?.current_position ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="organization_name">Organization</label>
                      <input id="organization_name" name="organization_name" defaultValue={String(specialistProfile?.organization_name ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="years_experience">Years of experience</label>
                      <input id="years_experience" name="years_experience" type="number" min="0" defaultValue={String(specialistProfile?.years_experience ?? 0)} />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="skills">Skills, separated by commas</label>
                      <input id="skills" name="skills" defaultValue={Array.isArray(specialistProfile?.skills) ? specialistProfile.skills.join(", ") : ""} />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="public_summary">Public professional summary</label>
                      <textarea id="public_summary" name="public_summary" defaultValue={String(specialistProfile?.public_summary ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="profile_visibility">Profile visibility</label>
                      <select id="profile_visibility" name="profile_visibility" defaultValue={String(specialistProfile?.profile_visibility ?? "owner_only")}>
                        <option value="owner_only">Only me</option>
                        <option value="registered_users">Registered users</option>
                        <option value="authorized_company">Approved recruiters</option>
                        <option value="public">Public professional summary</option>
                      </select>
                    </div>
                  </>
                )}
                {role === "laboratory" && (
                  <>
                    <div>
                      <label htmlFor="laboratory_name">Laboratory name</label>
                      <input id="laboratory_name" name="laboratory_name" defaultValue={String(specialistProfile?.laboratory_name ?? "")} required />
                    </div>
                    <div>
                      <label htmlFor="laboratory_type">Laboratory type</label>
                      <input id="laboratory_type" name="laboratory_type" defaultValue={String(specialistProfile?.laboratory_type ?? "Diagnostic Laboratory")} />
                    </div>
                    <div>
                      <label htmlFor="technical_head">Technical head</label>
                      <input id="technical_head" name="technical_head" defaultValue={String(specialistProfile?.technical_head ?? "")} />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="address">Laboratory address</label>
                      <input id="address" name="address" defaultValue={String(specialistProfile?.address ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="public_phone">Public phone</label>
                      <input id="public_phone" name="public_phone" defaultValue={String(specialistProfile?.public_phone ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="public_email">Public email</label>
                      <input id="public_email" name="public_email" type="email" defaultValue={String(specialistProfile?.public_email ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="website">Website</label>
                      <input id="website" name="website" type="url" defaultValue={String(specialistProfile?.website ?? "")} />
                    </div>
                    <div>
                      <label htmlFor="working_hours">Working hours</label>
                      <input id="working_hours" name="working_hours" defaultValue={String(specialistProfile?.working_hours ?? "")} />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="tests_offered">Tests offered, separated by commas</label>
                      <input id="tests_offered" name="tests_offered" defaultValue={Array.isArray(specialistProfile?.tests_offered) ? specialistProfile.tests_offered.join(", ") : ""} />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="species_served">Species or sectors served, separated by commas</label>
                      <input id="species_served" name="species_served" defaultValue={Array.isArray(specialistProfile?.species_served) ? specialistProfile.species_served.join(", ") : ""} />
                    </div>
                    <div className="form-span-2">
                      <label htmlFor="description">Laboratory description</label>
                      <textarea id="description" name="description" defaultValue={String(specialistProfile?.description ?? "")} />
                    </div>
                    <label className="checkbox-line"><input type="checkbox" name="emergency_service" defaultChecked={Boolean(specialistProfile?.emergency_service)} /> Emergency service available</label>
                  </>
                )}
                </div>
              </details>
              <p className="form-help">Saving account information does not authorize clinical practice or publish a clinic. Those reviews remain separate.</p>
              <FormSubmitButton pendingLabel="Saving profile...">
                Save profile
              </FormSubmitButton>
            </form>
      </section>
    </CareerWorkspaceFrame>
  );
}
