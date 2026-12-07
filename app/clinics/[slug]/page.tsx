import DemoBooking from "../DemoBooking";
import { isApprovedPublicClinic, loadCompatibleClinicQuery } from "@/lib/public-clinic-compat";
/* eslint-disable @next/next/no-img-element -- Approved Supabase Storage clinic media is displayed directly. */

import type { Metadata } from "next";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { demoClinics, demoClinicIsOnline } from "../demo-clinic";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import FormMessage from "../../components/FormMessage";
import FormSubmitButton from "../../components/FormSubmitButton";
import ProfilePhoto from "../../components/ProfilePhoto";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { getCurrentIdentity } from "@/lib/auth";
import {
  initials,
  type PublicClinic,
} from "@/lib/directories";
import { requestClinicMembershipAction } from "../../dashboard/clinics/actions";
import { requestClinicAppointmentAction } from "../actions";

export const dynamic = "force-dynamic";

const dayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

type ClinicService = {
  id: string;
  service_id: string;
  description: string | null;
  fee_min: number | null;
  fee_max: number | null;
  currency: string;
  duration_minutes: number | null;
  booking_enabled: boolean;
};

type ServiceCatalog = {
  id: string;
  service_name: string;
  category: string;
};

type AvailabilityRow = {
  day_of_week: number;
  is_open: boolean;
  is_24_hours: boolean;
  opens_at: string | null;
  closes_at: string | null;
  break_start: string | null;
  break_end: string | null;
  appointment_enabled: boolean;
  slot_minutes: number;
};

type ScheduleExceptionRow={
  exception_date:string;repeat_monthly:boolean;repeat_until:string|null;
  is_closed:boolean;opens_at:string|null;closes_at:string|null;reason:string|null;
  appointment_enabled:boolean;
};

type PublicMemberRow = {
  professional_user_id: string;
  designation: string | null;
  is_primary: boolean;
};

type PublicProfessionalBrief = {
  user_id: string | null;
  slug: string;
  full_name: string;
  professional_type: string;
  headline: string | null;
  current_position: string | null;
  image_url: string | null;
};

type PublicVetAffiliation = {
  veterinarian_user_id: string;
  veterinarian_name: string;
  is_primary: boolean;
};

type PublicTeamMember = PublicMemberRow & {
  vet_id?: string;
  slug?: string;
  full_name?: string;
  professional_type?: string;
  headline?: string | null;
  current_position?: string | null;
  image_url?: string | null;
};

type ClinicPageData = {
  clinic: PublicClinic;
  services: Array<
    ClinicService & {
      service_name?: string;
      category?: string;
    }
  >;
  availability: AvailabilityRow[];
  exceptions: ScheduleExceptionRow[];
  team: PublicTeamMember[];
};

function scheduleLabel(row: AvailabilityRow) {
  if (!row.is_open) return "Closed";
  if (row.is_24_hours) {
    return row.appointment_enabled
      ? "Open 24 hours · appointments accepted"
      : "Open 24 hours";
  }

  const hours = `${row.opens_at?.slice(0, 5) || ""}–${row.closes_at?.slice(0, 5) || ""}`;
  const breakLabel =
    row.break_start && row.break_end
      ? ` · break ${row.break_start.slice(0, 5)}–${row.break_end.slice(0, 5)}`
      : "";
  const bookingLabel = row.appointment_enabled
    ? ` · appointments every ${row.slot_minutes} min`
    : "";

  return `${hours}${breakLabel}${bookingLabel}`;
}

function pakistanToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = new Map(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.get("year")}-${values.get("month")}-${values.get("day")}`;
}

function loadDemoClinic(clinic: PublicClinic): ClinicPageData {
  const sampleServices = [
    { name: "General consultation", description: "Initial examination and a discussion of the animal’s history.", fee: 1500, minutes: 30, category: "Consultation" },
    { name: "Vaccination visit", description: "Wellness check and review of the animal’s vaccination record.", fee: 2000, minutes: 25, category: "Preventive care" },
    { name: "Diagnostic ultrasound", description: "Illustrative imaging appointment and report discussion.", fee: 3500, minutes: 40, category: "Diagnostics" },
    { name: "Follow-up consultation", description: "Progress check after an earlier visit.", fee: 1000, minutes: 20, category: "Consultation" },
  ];
  return {
    clinic,
    services: clinic.services.map((name, index) => {
      const service = sampleServices.find(item => item.name === name) ?? { name, description: "Illustrative consultation for this demo service.", fee: 1500, minutes: 30, category: "Consultation" };
      return {
      id: "demo-service-" + index,
      service_id: "demo-service-" + index,
      service_name: service.name,
      description: service.description,
      category: service.category,
      fee_min: service.fee,
      fee_max: service.fee,
      currency: "PKR",
      duration_minutes: service.minutes,
      booking_enabled: false,
      };
    }),
    availability: dayNames.map((_, day_of_week) => ({
      day_of_week,
      is_open: day_of_week !== 0,
      is_24_hours: false,
      opens_at: day_of_week === 0 ? null : "09:00",
      closes_at: day_of_week === 0 ? null : "18:00",
      break_start: day_of_week === 0 ? null : "13:00",
      break_end: day_of_week === 0 ? null : "14:00",
      appointment_enabled: false,
      slot_minutes: 30,
    })),
    exceptions: [],
    team: [
      { professional_user_id: "demo-lead", full_name: "Dr. Ayesha Demo", slug: "demo-veterinarian", designation: "Lead veterinarian (fictional)", is_primary: true },
      { professional_user_id: "demo-assistant", full_name: "Ali Demo", designation: "Clinic coordinator (fictional)", is_primary: false },
    ],
  };
}

async function loadClinic(
  slug: string,
): Promise<ClinicPageData | null> {
  const demo = demoClinics.find(item => item.slug === slug);
  if (demo) return loadDemoClinic(demo);
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const runQuery = (fields: string) => supabase
    .from("public_clinics")
    .select(fields)
    .eq("slug", slug)
    .maybeSingle();
  const result = await loadCompatibleClinicQuery(runQuery);
  if (result.error) throw new Error("The public clinic profile could not be loaded.");

  const clinic = (result.data as unknown as PublicClinic | null) ?? null;
  if (!clinic || !isApprovedPublicClinic(clinic)) return null;

  if (!clinic.id || clinic.is_sample) {
    return {
      clinic,
      services: [],
      availability: [],
      exceptions: [],
      team: [],
    };
  }

  const [
    { data: serviceRows },
    { data: catalogRows },
    { data: availabilityRows },
    { data: memberRows },
    { data: veterinarianRows },
    {data:exceptionRows},
  ] = await Promise.all([
    supabase
      .from("clinic_services")
      .select(
        "id, service_id, description, fee_min, fee_max, currency, duration_minutes, booking_enabled",
      )
      .eq("clinic_id", clinic.id)
      .eq("is_active", true)
      .eq("is_public", true),
    supabase
      .from("service_catalog")
      .select("id, service_name, category")
      .eq("is_active", true),
    supabase
      .from("clinic_availability")
      .select(
        "day_of_week, is_open, is_24_hours, opens_at, closes_at, break_start, break_end, appointment_enabled, slot_minutes",
      )
      .eq("clinic_id", clinic.id)
      .order("day_of_week"),
    supabase
      .from("clinic_members")
      .select(
        "professional_user_id, designation, is_primary",
      )
      .eq("clinic_id", clinic.id)
      .eq("membership_status", "active")
      .eq("is_public", true)
      .order("is_primary", { ascending: false }),
    supabase.from("public_clinic_veterinarian_affiliations")
      .select("veterinarian_user_id,veterinarian_name,is_primary")
      .eq("clinic_id", clinic.id)
      .order("is_primary", { ascending: false })
      .limit(100),
    supabase.from("clinic_schedule_exceptions")
      .select("exception_date,repeat_monthly,repeat_until,is_closed,opens_at,closes_at,reason,appointment_enabled")
      .eq("clinic_id",clinic.id)
      .order("exception_date",{ascending:true}).limit(100),
  ]);

  const catalogMap = new Map(
    ((catalogRows ?? []) as ServiceCatalog[]).map(
      (row) => [row.id, row],
    ),
  );

  const services = (
    (serviceRows ?? []) as ClinicService[]
  ).map((row) => ({
    ...row,
    service_name:
      catalogMap.get(row.service_id)?.service_name,
    category: catalogMap.get(row.service_id)?.category,
  }));

  const publicMembers =
    (memberRows ?? []) as PublicMemberRow[];
  const memberIds = publicMembers.map(
    (row) => row.professional_user_id,
  );

  let professionalRows: PublicProfessionalBrief[] = [];
  if (memberIds.length) {
    const { data: professionals } = await supabase
      .from("public_professionals")
      .select(
        "user_id, slug, full_name, professional_type, headline, current_position, image_url",
      )
      .in("user_id", memberIds);
    professionalRows =
      (professionals ?? []) as PublicProfessionalBrief[];
  }

  const professionalMap = new Map(
    professionalRows
      .filter((row) => row.user_id)
      .map((row) => [row.user_id as string, row]),
  );

  const publicVets = (veterinarianRows ?? []) as PublicVetAffiliation[];
  const publicVetMap = new Map(publicVets.map((vet) => [vet.veterinarian_user_id, vet]));
  const team: PublicTeamMember[] = publicMembers.map((membership) => {
    const professional = professionalMap.get(membership.professional_user_id);
    const veterinarian = publicVetMap.get(membership.professional_user_id);
    return {
      ...membership,
      ...professional,
      full_name: veterinarian?.veterinarian_name ?? professional?.full_name,
      vet_id: veterinarian?.veterinarian_user_id,
    };
  });
  const visibleTeamIds = new Set(team.map((member) => member.professional_user_id));
  for (const veterinarian of publicVets) {
    if (!visibleTeamIds.has(veterinarian.veterinarian_user_id)) {
      team.push({
        professional_user_id: veterinarian.veterinarian_user_id,
        designation: null,
        is_primary: veterinarian.is_primary,
        full_name: veterinarian.veterinarian_name,
        vet_id: veterinarian.veterinarian_user_id,
      });
    }
  }
  team.sort((a, b) => Number(b.is_primary) - Number(a.is_primary));

  return {
    clinic,
    services,
    availability:
      (availabilityRows ?? []) as AvailabilityRow[],
    exceptions:(exceptionRows??[]) as ScheduleExceptionRow[],
    team,
  };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const pageData = await loadClinic(slug);
  const clinic = pageData?.clinic;

  if (!clinic) return { title: "Veterinary Clinic" };

  return {
    title: `${clinic.clinic_name} | Veterinary Clinic in ${clinic.city || "Pakistan"}`,
    description:
      clinic.description ||
      `${clinic.clinic_name} veterinary facility profile on VetConnect Pakistan.`,
    alternates: { canonical: `/clinics/${slug}` },
    robots: clinic.is_sample
      ? { index: false, follow: true }
      : undefined,
  };
}

export default async function ClinicDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    error?: string;
    message?: string;
  }>;
}) {
  const { slug } = await params;
  const messages = await searchParams;
  const pageData = await loadClinic(slug);
  if (!pageData) notFound();

  const { clinic, services, availability, exceptions, team } =
    pageData;
  const primaryVeterinarian = team.find(member => member.vet_id && member.is_primary && member.full_name)
    ?? team.find(member => member.vet_id && member.full_name);
  const demoVeterinarian = clinic.is_sample ? team.find(member => member.is_primary && member.slug) : undefined;
  const identity = await getCurrentIdentity();

  const canClaim = Boolean(
    clinic.id &&
      !clinic.is_sample &&
      identity?.roles.some((role) =>
        ["veterinarian", "professional"].includes(role),
      ),
  );

  let membershipStatus: string | null = null;
  if (canClaim && identity && clinic.id) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("clinic_members")
      .select("membership_status")
      .eq("clinic_id", clinic.id)
      .eq("professional_user_id", identity.userId)
      .maybeSingle();
    membershipStatus =
      data?.membership_status ?? null;
  }

  const appointmentEnabled =
    !clinic.is_sample &&
    availability.some(
      (row) => row.is_open && row.appointment_enabled,
    );

  const bookableServices = services.filter(
    (service) => service.booking_enabled,
  );

  return (
    <main>
      <SiteHeader />

      {clinic.cover_image_url && (
        <div className="clinic-public-cover">
          <img
            src={clinic.cover_image_url}
            alt={`${clinic.clinic_name} facility`}
          />
        </div>
      )}

      <section className="page-hero">
        <div className="shell company-profile-hero">
          <div className="company-mark company-profile-logo profile-photo-frame">
            <ProfilePhoto
              imageUrl={clinic.logo_url ?? null}
              name={clinic.clinic_name}
              fallback={initials(clinic.clinic_name)}
            />
          </div>

          <div>
            <span className="section-kicker">
              {clinic.is_sample
                ? "DEMO CLINIC · FICTIONAL PROFILE"
                : "VETCONNECT-REVIEWED FACILITY"}
            </span>

            <h1>{clinic.clinic_name}</h1>
            {primaryVeterinarian && <p><strong>{primaryVeterinarian.is_primary ? "Lead veterinarian:" : "Affiliated veterinarian:"}</strong>{" "}
              <Link href={"/vets/" + encodeURIComponent(primaryVeterinarian.vet_id ?? "")}>{primaryVeterinarian.full_name}</Link>
            </p>}
            {demoVeterinarian && <p><strong>Demo veterinarian:</strong>{" "}
              <Link href={"/professionals/" + demoVeterinarian.slug}>{demoVeterinarian.full_name}</Link>
            </p>}
            {clinic.is_sample && <p role="status"><strong>Demo data only.</strong> Staff, fees and hours are examples. Booking is disabled.</p>}
            <p>
              {clinic.description ||
                clinic.facility_type}
            </p>

            <div className="profile-chips">
              <span>{clinic.facility_type}</span>
              <span>{clinic.city || "Pakistan"}</span>
              {clinic.emergency_service && (
                <span>Emergency service</span>
              )}
            </div>
            {!clinic.is_sample && <div className="card-actions">
              {appointmentEnabled && <Link className="button button-primary" href="#appointment">Request an appointment</Link>}
              {!appointmentEnabled && clinic.public_phone && <a className="button button-primary" href={`tel:${clinic.public_phone.replace(/[^+\d]/g, "")}`}>Call clinic</a>}
            </div>}
          </div>
        </div>
      </section>

      <section className="section compact-section">
        <div className="shell">
          <FormMessage {...messages} />

          <div className="company-contact-grid">
            <article>
              <span>Location</span>
              <b>
                {clinic.address ||
                  [
                    clinic.city,
                    clinic.tehsil,
                    clinic.district,
                    clinic.province,
                  ]
                    .filter(Boolean)
                    .join(", ") ||
                  "Pakistan"}
              </b>
              {clinic.other_cities?.length ? <small>Additional service cities: {clinic.other_cities.join(", ")}</small> : null}
            </article>

            <article>
              <span>Public contact</span>
              <b>
                {clinic.public_phone ||
                  clinic.public_email ||
                  "Contact details not published"}
              </b>
            </article>

            <article>
              <span>Working hours</span>
              <b>
                {clinic.working_hours ||
                  "Weekly schedule not published"}
              </b>
            </article>
          </div>
        </div>
      </section>

      <section className="section section-soft">
        <div className="shell feature-columns">
          <div>
            <h3>Clinic services & rate card</h3>
            <p>Fees shown are clinic-provided estimates in Pakistani rupees. Final charges depend on the service and the clinic&apos;s confirmation.</p>
            {services.length ? (
              <div className="vc-public-rates">
                {services.map(service => (
                  <article className="vc-public-rate" key={service.id}>
                    <div className="vc-public-rate-title">
                      <h4>{service.service_name || "Veterinary service"}</h4>
                      <strong>{service.fee_min===null && service.fee_max===null?"Ask for fee":service.fee_min!==null&&service.fee_max!==null&&service.fee_min!==service.fee_max
                      ? `PKR ${service.fee_min.toLocaleString("en-PK")}–${service.fee_max.toLocaleString("en-PK")}`
                      : `PKR ${(service.fee_min??service.fee_max)?.toLocaleString("en-PK")}`}</strong>
                    </div>
                    {service.description&&<p>{service.description}</p>}
                    <div className="status-cluster">
                      {service.duration_minutes&&<span className="status-pill">{service.duration_minutes} minutes</span>}
                      <span className="status-pill">{clinic.is_sample?"Example service":service.booking_enabled && appointmentEnabled?"Request appointment":"Contact clinic"}</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="profile-chips">
                {clinic.services.map(item=><span key={item}>{item}</span>)}
              </div>
            )}
          </div>

          <div>
            <h3>Species served</h3>
            <div className="profile-chips">
              {clinic.species.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>

          <div>
            <h3>Verification</h3>
            <p>
              {clinic.profile_verified
                ? "VetConnect reviewed this facility profile. This does not establish that the responsible veterinarian's PVMC registration has been verified."
                : clinic.is_sample
                  ? "This is a sample profile."
                  : "Verification review is pending."}
            </p>
          </div>

          <div>
            <h3>Appointments</h3>
            <p>
              {appointmentEnabled
                ? "This clinic accepts appointment requests on selected published days and times."
                : clinic.is_sample ? "Example booking: choose a service, check the published hours, then request a time. This demo does not submit appointments."
                  : "Online booking is unavailable at this clinic. Contact the clinic to arrange your visit."}
            </p>
            {!clinic.is_sample && <p>Confirm the fee and payment method directly with the clinic. Online payment is unavailable on this page.</p>}
          </div>
        </div>
      </section>

      {availability.length > 0 && (
        <section className="section compact-section">
          <div className="shell">
            <div className="section-heading">
              <span className="section-kicker">
                WEEKLY AVAILABILITY
              </span>
              <h2>Opening and appointment hours.</h2>
              <p>
                Appointment acceptance may differ from general
                opening hours.
              </p>
            </div>

            <div className="workspace-record-list">
              {dayNames.map((dayName, dayOfWeek) => {
                const row = availability.find(
                  (item) =>
                    item.day_of_week === dayOfWeek,
                );

                return (
                  <article key={dayName}>
                    <div>
                      <h3>{dayName}</h3>
                      <p>
                        {row
                          ? scheduleLabel(row)
                          : "Schedule not published"}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
            {exceptions.some(row=>row.repeat_monthly||row.exception_date>=pakistanToday())&&(
              <div className="backend-form-card" style={{marginTop:"1rem"}}>
                <h3>Holidays & special opening hours</h3>
                <p>Special-date notices override normal weekly opening hours for those dates.</p>
                <div className="workspace-record-list">
                  {exceptions.filter(row=>row.repeat_monthly||row.exception_date>=pakistanToday()).slice(0,12).map(row=>(
                    <article key={row.exception_date}>
                      <div>
                        <h4>{row.repeat_monthly?`Every month on day ${Number(row.exception_date.slice(8,10))}`:row.exception_date}</h4>
                        <p>{row.is_closed?"Closed":`Special hours: ${row.opens_at?.slice(0,5)}–${row.closes_at?.slice(0,5)}`}
                          {row.reason?` · ${row.reason}`:""}
                          {row.repeat_until?` · Until ${row.repeat_until}`:""}</p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {team.length > 0 && (
        <section className="section section-soft">
          <div className="shell">
            <div className="section-heading">
              <span className="section-kicker">
                CLINIC TEAM
              </span>
              <h2>Public professional affiliations.</h2>
              <p>
                Professional affiliation and facility ownership do
                not replace VetConnect or PVMC credential
                verification.
              </p>
            </div>

            <div className="company-grid">
              {team.map((member) => (
                <article
                  key={member.professional_user_id}
                >
                  <div className="company-mark large profile-photo-frame">
                    <ProfilePhoto
                      imageUrl={member.image_url ?? null}
                      name={
                        member.full_name ||
                        member.designation ||
                        "Clinic professional"
                      }
                      fallback={initials(
                        member.full_name ||
                          member.designation ||
                          "Clinic professional",
                      )}
                    />
                  </div>

                  {member.is_primary && (
                    <span className="sample-label">
                      Primary professional
                    </span>
                  )}

                  <h3>
                    {member.full_name ||
                      member.designation ||
                      "Clinic professional"}
                  </h3>

                  <p>
                    {member.designation ||
                      member.current_position ||
                      member.professional_type ||
                      "Professional affiliation"}
                  </p>

                  {member.vet_id && (
                    <Link
                      className="button button-secondary button-full"
                      href={`/vets/${encodeURIComponent(member.vet_id)}`}
                      aria-label={`Find a Vet profile for ${member.full_name ?? "clinic veterinarian"}`}
                    >
                      View Find a Vet profile
                    </Link>
                  )}
                  {member.slug && (
                    <Link
                      className="button button-secondary button-full"
                      href={`/professionals/${member.slug}`}
                    >
                      View professional
                    </Link>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {clinic.is_sample && <section className="section compact-section"><div className="shell">
        <h2>Try a demo appointment</h2>
        <p>Choose a service, visit type and example slot to preview the booking.</p>
        <DemoBooking services={clinic.services} visitType={demoClinicIsOnline(clinic) ? "Online consultation" : "Clinic visit"} />
      </div></section>}
      {appointmentEnabled && clinic.id && (
        <section id="appointment" className="section compact-section">
          <div className="shell two-col">
            <div>
              <span className="section-kicker">
                REQUEST APPOINTMENT
              </span>
              <h2>
                Choose a date and time from the clinic&apos;s
                published availability.
              </h2>
              <p>
                This is a request, not an automatic confirmation.
                The clinic confirms or contacts you after review.
              </p>
            </div>

            {!identity ? (
              <div><Link className="button button-primary" href={`/login?next=${encodeURIComponent("/clinics/" + encodeURIComponent(clinic.slug) + "#appointment")}`}>
                Log in to request an appointment
              </Link></div>
            ) : <form
              className="backend-form-card"
              action={requestClinicAppointmentAction}
            >
              <input
                type="hidden"
                name="clinic_id"
                value={clinic.id}
              />
              <input
                type="hidden"
                name="slug"
                value={clinic.slug}
              />
              <input type="hidden" name="idempotency_key" value={randomUUID()}/>

              <label htmlFor="contact_name">
                Your name
              </label>
              <input
                id="contact_name"
                name="contact_name"
                defaultValue={
                  identity?.profile?.full_name ?? ""
                }
                required
              />

              <div className="form-grid">
                <label>
                  Email
                  <input
                    name="contact_email"
                    type="email"
                    defaultValue={identity?.email ?? ""}
                  />
                </label>

                <label>
                  Phone
                  <input
                    name="contact_phone"
                    type="tel"
                  />
                </label>
              </div>

              <label>
                Animal / species
                <input
                  name="animal_species"
                  placeholder="Dog, cat, cattle, poultry..."
                />
              </label>

              {bookableServices.length > 0 && (
                <label>
                  Service
                  <select
                    name="service_id"
                    defaultValue=""
                  >
                    <option value="">
                      General appointment · clinic to confirm the fee and duration
                    </option>
                    {bookableServices.map((service) => (
                      <option
                        key={service.service_id}
                        value={service.service_id}
                      >
                        {service.service_name || "Veterinary service"} · {service.fee_min===null&&service.fee_max===null?"Ask for fee":service.fee_min!==null&&service.fee_max!==null&&service.fee_min!==service.fee_max?`PKR ${service.fee_min.toLocaleString("en-PK")}–${service.fee_max.toLocaleString("en-PK")}`:`PKR ${(service.fee_min??service.fee_max)?.toLocaleString("en-PK")}`} · {service.duration_minutes??availability.find(row=>row.is_open)?.slot_minutes??30} min
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="form-grid">
                <label>
                  Preferred date
                  <input
                    type="date"
                    name="preferred_date"
                    min={pakistanToday()}
                    required
                  />
                </label>

                <label>
                  Preferred time
                  <input
                    type="time"
                    name="preferred_time"
                    required
                  />
                </label>
              </div>

              <p className="form-help">
                The system validates the selected day and time
                against the clinic&apos;s weekly appointment
                schedule before submitting.
              </p>

              <label>
                Reason for visit
                <textarea
                  name="reason"
                  placeholder="Briefly describe the animal's problem or purpose of visit."
                  required
                />
              </label>

              <FormSubmitButton pendingLabel="Sending request...">
                Send appointment request
              </FormSubmitButton>
            </form>}
          </div>
        </section>
      )}

      {canClaim && clinic.id && (
        <section className="section compact-section">
          <div className="shell two-col">
            <div>
              <span className="section-kicker">
                PROFESSIONAL AFFILIATION
              </span>
              <h2>
                Link this clinic to your professional profile.
              </h2>
              <p>
                Clinic affiliation does not replace PVMC or
                professional verification. The facility owner
                reviews the claim separately.
              </p>
            </div>

            <div className="backend-form-card">
              {membershipStatus ? (
                <div className="setup-notice">
                  <p>
                    Your clinic affiliation status is{" "}
                    <strong>{membershipStatus}</strong>.
                  </p>
                </div>
              ) : (
                <form action={requestClinicMembershipAction}>
                  <input
                    type="hidden"
                    name="clinic_id"
                    value={clinic.id}
                  />
                  <input
                    type="hidden"
                    name="slug"
                    value={clinic.slug}
                  />

                  <label htmlFor="designation">
                    Your designation at this clinic
                  </label>
                  <input
                    id="designation"
                    name="designation"
                    placeholder="Veterinarian, consultant, surgeon, medical director"
                  />

                  <label className="checkbox-line">
                    <input
                      type="checkbox"
                      name="is_public"
                    />{" "}
                    Show this affiliation publicly after approval
                  </label>

                  <FormSubmitButton pendingLabel="Submitting affiliation...">
                    Request clinic affiliation
                  </FormSubmitButton>
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      <section className="section compact-section">
        <div className="shell card-actions">
          <Link
            className="button button-secondary"
            href="/clinics"
          >
            Back to facilities
          </Link>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
