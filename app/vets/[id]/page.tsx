import {publicConsultations} from "@/lib/consultation/public";
import PublicOptions from "@/app/components/consultation/PublicOptions";
import { matchesCity } from "@/lib/city-normalization";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "../../components/SiteHeader";
import SiteFooter from "../../components/SiteFooter";
import VetVerificationBadges from "../../components/VetVerificationBadges";
import styles from "./vet-profile.module.css";
import ProfilePhoto from "../../components/ProfilePhoto";
import { PublicContactLinks } from "../../components/ExternalLinks";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { initials, type PublicVeterinarian } from "@/lib/directories";
import AppointmentRequestForm from "../AppointmentRequestForm";
import { isAppointmentDate } from "@/lib/appointment-input";
import { VET_SERVICE_SECTORS, VET_SERVICE_DELIVERY_MODES, vetServiceCategoryLabels, vetServiceSpeciesLabels, type PublicVetPracticeService } from "@/lib/vet-practice-services";
type PublicClinicAffiliation = {
  clinic_id: string;
  clinic_slug: string;
  clinic_name: string;
  clinic_city: string | null;
};

const cataloguePrice = new Intl.NumberFormat("en-PK", { style: "currency", currency: "PKR" });

export const dynamic = "force-dynamic";
function pkToday(){return new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Karachi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())}
function plusPkDays(value:string,days:number){const date=new Date(`${value}T00:00:00Z`);date.setUTCDate(date.getUTCDate()+days);return date.toISOString().slice(0,10)}
async function loadVeterinarian(id:string):Promise<PublicVeterinarian|null>{ if(!isSupabaseConfigured())return null; const supabase=await createClient(); const select="user_id, full_name, qualifications, specialization, veterinary_sector, years_experience, city, province, district, tehsil, services, profile_verified, pvmc_verified, image_url, address, google_maps_url"; const a=await supabase.from("public_veterinarians").select(select).eq("user_id",id).maybeSingle(); if(a.data?.profile_verified)return a.data as PublicVeterinarian; const m=await supabase.from("public_managed_veterinarians").select("user_id, full_name, qualifications, specialization, veterinary_sector, years_experience, city, province, district, tehsil, services, profile_verified, pvmc_verified, image_url, address, google_maps_url, public_phone, contact_email").eq("user_id",id).maybeSingle(); return m.data?.profile_verified?(m.data as PublicVeterinarian):null; }
export async function generateMetadata({params}:{params:Promise<{id:string}>}):Promise<Metadata>{const {id}=await params;const v=await loadVeterinarian(id);if(!v)return{title:"Veterinarian Profile"};return{title:`${v.full_name} | ${v.specialization||"Veterinarian"}`,description:`${v.full_name}, ${v.qualifications||"veterinary professional"}. ${v.specialization||"Veterinary services"} in ${v.city||"Pakistan"}.`,alternates:{canonical:`/vets/${id}`},robots:v.is_sample?{index:false,follow:true}:undefined};}
export default async function VeterinarianProfilePage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{appointment?:string;detail?:string;date?:string}>}){
  const {id}=await params;const q=await searchParams;const v=await loadVeterinarian(id);if(!v)notFound();
  const consultation=(await publicConsultations([v.user_id])).get(v.user_id);
  const db=await createClient();
  const relatedSelect = "user_id,full_name,specialization,veterinary_sector,city,services,years_experience,image_url,profile_verified,pvmc_verified";
  const [{data:appointmentOffer}, serviceResult, affiliationResult, reviewedResult, professionalResult, registeredResult, managedResult] = await Promise.all([
    db.from("public_veterinarian_appointment_offers").select("user_id,fee_pkr").eq("user_id",v.user_id).maybeSingle(),
    db.from("public_vet_practice_service_items").select("id,veterinarian_user_id,service_name,sector,specialty,specialty_other,categories,species,delivery_mode,price_mode,fee_pkr")
      .eq("veterinarian_user_id",v.user_id).order("service_name").limit(100),
    db.from("public_clinic_veterinarian_affiliations").select("clinic_id,clinic_slug,clinic_name,clinic_city")
      .eq("veterinarian_user_id",v.user_id).order("clinic_name").limit(100),
    db.from("public_reviewed_vet_service_offers").select("id").eq("veterinarian_user_id",v.user_id).limit(250),
    db.from("public_professionals").select("slug,headline,current_position,organization_name,public_summary,skills")
      .eq("user_id",v.user_id).eq("profile_verified",true).maybeSingle(),
    db.from("public_veterinarians").select(relatedSelect).eq("profile_verified",true).eq("pvmc_verified",true)
      .neq("user_id",v.user_id).order("full_name").limit(250),
    db.from("public_managed_veterinarians").select(relatedSelect).eq("profile_verified",true).eq("pvmc_verified",true)
      .neq("user_id",v.user_id).order("full_name").limit(250),
  ]);
  const professional = professionalResult.data;
  const normalized = (value?: string | null) => value?.trim().toLowerCase() || "";
  const serviceNames = new Set(v.services.map(normalized));
  const related = [...new Map([...(managedResult.data ?? []), ...(registeredResult.data ?? [])]
    .map(row => [row.user_id, row])).values()]
    .map(row => {
      const sharedServices = (row.services ?? []).filter((service: string) => serviceNames.has(normalized(service))).length;
      const sameSpecialty = Boolean(v.specialization && normalized(row.specialization) === normalized(v.specialization));
      const sameSector = Boolean(v.veterinary_sector && normalized(row.veterinary_sector) === normalized(v.veterinary_sector));
      const sameCity = Boolean(v.city && matchesCity(row.city, v.city));
      return { row, relevance: (sameSpecialty ? 6 : 0) + (sameSector ? 4 : 0) + Math.min(sharedServices, 3) * 2 + (sameCity ? 2 : 0) };
    })
    .filter(item => item.relevance > 0)
    .sort((a, b) => b.relevance - a.relevance || (b.row.years_experience ?? 0) - (a.row.years_experience ?? 0)
      || a.row.full_name.localeCompare(b.row.full_name))
    .slice(0, 3);
  const publicClinics = v.is_sample ? [] : (affiliationResult.data ?? []) as PublicClinicAffiliation[];
  const bookableOfferIds = new Set((reviewedResult.data ?? []).map(row=>row.id));
  const serviceCatalogue = (serviceResult.data ?? []) as PublicVetPracticeService[];
  const selectedDate=isAppointmentDate(q.date)?q.date:undefined;
  let slots:{time:string;duration:number}[]|undefined;let slotLoadFailed=false;
  if(appointmentOffer&&selectedDate){
    const {data,error}=await db.rpc("get_veterinarian_open_slots",{p_veterinarian_user_id:v.user_id,p_date:selectedDate});
    if(error)slotLoadFailed=true;else slots=((data??[]) as {slot_time:string;duration_minutes:number}[]).map(row=>({time:row.slot_time.slice(0,5),duration:row.duration_minutes}));
  }
  const location = [v.tehsil || v.city, v.district, v.province]
    .filter((part, index, parts) => part && parts.indexOf(part) === index).join(", ");
  const hasProfessionalInfo = Boolean(v.qualifications || v.veterinary_sector || v.specialization || v.years_experience > 0);
  const hasContactInfo = Boolean(location || v.address || v.public_phone || v.contact_email || v.google_maps_url);
  return <main>
    <SiteHeader />
    <section className="page-hero">
      <div className={"shell " + styles.hero}>
        <div className={"company-mark profile-photo-frame " + styles.portrait}>
          <ProfilePhoto imageUrl={v.image_url} name={v.full_name} fallback={initials(v.full_name)} />
        </div>
        <div>
          <Link href="/vets" className={styles.back}>← Find a Vet</Link>
          <h1>{v.full_name}<VetVerificationBadges credentialVerified={v.pvmc_verified} profileVerified={v.profile_verified} sample={v.is_sample} /></h1>
          <p>{v.specialization || v.veterinary_sector || "Veterinarian"}{v.city && <> · <Link className={styles.cityLink}
            href={"/vets?" + new URLSearchParams({ city: v.city })}>{v.city}</Link></>}</p>
          <div className="hero-actions">
            {appointmentOffer && <Link href="#request-appointment" className="button button-primary">Request an appointment</Link>}
            <Link href={publicClinics.length > 0 ? "#vet-public-clinics" : "/clinics"} className="button button-secondary">
              {publicClinics.length > 0 ? "Affiliated clinics" : "Browse clinic directory"}
            </Link>
          </div>
        </div>
      </div>
    </section>
    <section className="section compact-section"><div className="shell">
      <div className={styles.panels}>
        <section>
          <h2>Expertise</h2>
          {hasProfessionalInfo ? <dl>
            {v.specialization && <div><dt>Specialization</dt><dd>{v.specialization}</dd></div>}
            {v.veterinary_sector && <div><dt>Sector</dt><dd>{v.veterinary_sector}</dd></div>}
            {v.qualifications && <div><dt>Qualification</dt><dd>{v.qualifications}</dd></div>}
            {v.years_experience > 0 && <div><dt>Experience</dt><dd>{v.years_experience} {v.years_experience === 1 ? "year" : "years"}</dd></div>}
          </dl> : <p>Expertise details have not been added.</p>}
        </section>
        <section id="vet-services">
          <h2>Services</h2>
          {v.services.length > 0 ? <div className="profile-chips">
            {v.services.slice(0, 3).map((service, index) => <Link className={styles.serviceLink} key={service + index}
              href={"/vets?" + new URLSearchParams({ service })}>{service}</Link>)}
            {v.services.length > 3 && <details className={styles.moreServices}>
              <summary>More services ({v.services.length - 3})</summary>
              <div className={styles.serviceLinks}>{v.services.slice(3).map((service, index) => (
                <Link key={service + index} href={"/vets?" + new URLSearchParams({ service })}>{service}</Link>
              ))}</div>
            </details>}
          </div> : <p>Services have not been listed.</p>}
        </section>
        <section>
          <h2>Location &amp; contact</h2>
          {location && <p>{location}</p>}
          {v.address && <p>{v.address}</p>}
          <div className={styles.contact}><PublicContactLinks phone={v.public_phone} email={v.contact_email} mapUrl={v.google_maps_url} /></div>
          {!hasContactInfo && <p>Public contact details have not been added.</p>}
        </section>
      </div>
      {professional && (professional.headline || professional.current_position || professional.organization_name
        || professional.public_summary || professional.skills?.length > 0) && (
        <section className={styles.history} aria-labelledby="professional-background">
          <h2 id="professional-background">Professional background</h2>
          {professional.headline && <p><strong>{professional.headline}</strong></p>}
          {(professional.current_position || professional.organization_name) && (
            <p>{[professional.current_position, professional.organization_name].filter(Boolean).join(" · ")}</p>
          )}
          {professional.public_summary && <p className={styles.summaryText}>{professional.public_summary}</p>}
          {professional.skills?.length > 0 && <div className={styles.serviceLinks}>
            {professional.skills.map((skill: string, index: number) => (
              <Link key={skill + index} href={"/professionals?" + new URLSearchParams({ q: skill })}>{skill}</Link>
            ))}
          </div>}
          {professional.slug && <Link className={styles.back} href={"/professionals/" + professional.slug}>View professional profile</Link>}
        </section>
      )}
      {publicClinics.length > 0 && (
    <section className="backend-form-card" aria-labelledby="vet-public-clinics">
        <div className="section-heading">
          <h2 id="vet-public-clinics">Affiliated clinics</h2>
          <p>These are approved public affiliations, not an indication of current availability at a clinic.</p>
        </div>
        <ul>
          {publicClinics.map((clinic) => (
            <li key={clinic.clinic_id}>
              <Link href={`/clinics/${encodeURIComponent(clinic.clinic_slug)}`}>{clinic.clinic_name}</Link>
              {clinic.clinic_city ? ` · ${clinic.clinic_city}` : ""}
            </li>
          ))}
        </ul>
    </section>
  )}{serviceCatalogue.length > 0 && <section className="backend-form-card" aria-labelledby="practice-services-heading"><h2 id="practice-services-heading">Services and listed prices</h2><p>Only reviewed online offers display a service appointment link. Other prices are informational.</p><ul className="workspace-record-list">{serviceCatalogue.map(item => <li key={item.id}><strong><Link className={styles.serviceLink} href={"/vets?" + new URLSearchParams({ service: item.service_name })}>{item.service_name}</Link></strong><p>{VET_SERVICE_SECTORS[item.sector]} · {vetServiceCategoryLabels(item).join(", ")} · {vetServiceSpeciesLabels(item).join(", ")} · {VET_SERVICE_DELIVERY_MODES[item.delivery_mode]} · {item.price_mode === "exact" && item.fee_pkr !== null ? cataloguePrice.format(item.fee_pkr) : "Request a quote"}</p>{bookableOfferIds.has(item.id) && <Link href={`/vets/${v.user_id}/service-appointment?offer=${item.id}`}>Request this service</Link>}</li>)}</ul></section>}<PublicOptions service={consultation}/>{q.appointment==="requested"&&<p role="status">Your appointment request was sent. The veterinarian must confirm it; check your appointment workspace for updates.</p>}{q.appointment==="error"&&<p role="alert">Appointment request could not be sent: {q.detail||"please verify your information and requested time."}</p>}{q.appointment==="invalid"&&<p role="alert">Please enter a valid date and time.</p>}{appointmentOffer&&<section id="request-appointment" className={styles.appointment}><AppointmentRequestForm veterinarianId={v.user_id} feePkr={appointmentOffer.fee_pkr} selectedDate={selectedDate} slots={slots} slotLoadFailed={slotLoadFailed} minDate={pkToday()} maxDate={plusPkDays(pkToday(),90)}/></section>}
      {related.length > 0 && <section className={styles.related} aria-labelledby="related-vets">
        <div className={styles.relatedHeader}>
          <h2 id="related-vets">Related veterinarians</h2>
          <Link className={styles.cityLink} href={v.city ? "/vets?" + new URLSearchParams({ city: v.city }) : "/vets"}>
            {v.city ? "More veterinarians in " + v.city : "Browse all veterinarians"} →
          </Link>
        </div>
        <div className={styles.relatedGrid}>
          {related.map(({ row }) => (
            <article className={styles.cardIdentity} key={row.user_id}>
              <Link className={"company-mark profile-photo-frame " + styles.cardPhoto} href={"/vets/" + row.user_id} aria-label={"View profile for " + row.full_name}>
                <ProfilePhoto imageUrl={row.image_url} name={row.full_name} fallback={initials(row.full_name)} />
              </Link>
              <div>
                <h3><Link href={"/vets/" + row.user_id}>{row.full_name}</Link><VetVerificationBadges credentialVerified={row.pvmc_verified} profileVerified={row.profile_verified} /></h3>
                <p>{row.specialization || row.veterinary_sector}{row.city && <> · <Link className={styles.cityLink}
                  href={"/vets?" + new URLSearchParams({ city: row.city })}>{row.city}</Link></>}</p>
                {row.years_experience > 0 && <small>{row.years_experience} {row.years_experience === 1 ? "year" : "years"} of experience</small>}
              </div>
            </article>
          ))}
        </div>
      </section>}
    </div></section><SiteFooter/></main>
}
