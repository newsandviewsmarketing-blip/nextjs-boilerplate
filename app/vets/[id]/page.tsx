import {publicConsultations} from "@/lib/consultation/public";
import PublicOptions from "@/app/components/consultation/PublicOptions";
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
  const [{data:appointmentOffer}, serviceResult, affiliationResult, reviewedResult] = await Promise.all([
    db.from("public_veterinarian_appointment_offers").select("user_id,fee_pkr").eq("user_id",v.user_id).maybeSingle(),
    db.from("public_vet_practice_service_items").select("id,veterinarian_user_id,service_name,sector,specialty,specialty_other,categories,species,delivery_mode,price_mode,fee_pkr")
      .eq("veterinarian_user_id",v.user_id).order("service_name").limit(100),
    db.from("public_clinic_veterinarian_affiliations").select("clinic_id,clinic_slug,clinic_name,clinic_city")
      .eq("veterinarian_user_id",v.user_id).order("clinic_name").limit(100),
    db.from("public_reviewed_vet_service_offers").select("id").eq("veterinarian_user_id",v.user_id).limit(250),
  ]);
  const publicClinics = v.is_sample ? [] : (affiliationResult.data ?? []) as PublicClinicAffiliation[];
  const bookableOfferIds = new Set((reviewedResult.data ?? []).map(row=>row.id));
  const serviceCatalogue = (serviceResult.data ?? []) as PublicVetPracticeService[];
  const selectedDate=q.date&&/^\d{4}-\d{2}-\d{2}$/.test(q.date)?q.date:undefined;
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
          <h1>{v.full_name}</h1>
          <VetVerificationBadges credentialVerified={v.pvmc_verified} profileVerified={v.profile_verified} sample={v.is_sample} />
          <p>{[v.specialization || v.veterinary_sector || "Veterinarian", v.city].filter(Boolean).join(" · ")}</p>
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
        <section>
          <h2>Services</h2>
          {v.services.length > 0 ? <div className="profile-chips">
            {v.services.map((service, index) => <span key={service + index}>{service}</span>)}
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
  )}{serviceCatalogue.length > 0 && <section className="backend-form-card" aria-labelledby="practice-services-heading"><h2 id="practice-services-heading">Services and listed prices</h2><p>Only reviewed online offers display a service appointment link. Other prices are informational.</p><ul className="workspace-record-list">{serviceCatalogue.map(item => <li key={item.id}><strong>{item.service_name}</strong><p>{VET_SERVICE_SECTORS[item.sector]} · {vetServiceCategoryLabels(item).join(", ")} · {vetServiceSpeciesLabels(item).join(", ")} · {VET_SERVICE_DELIVERY_MODES[item.delivery_mode]} · {item.price_mode === "exact" && item.fee_pkr !== null ? cataloguePrice.format(item.fee_pkr) : "Request a quote"}</p>{bookableOfferIds.has(item.id) && <Link href={`/vets/${v.user_id}/service-appointment?offer=${item.id}`}>Request this service</Link>}</li>)}</ul></section>}<PublicOptions service={consultation}/>{q.appointment==="requested"&&<p role="status">Your appointment request was sent. The veterinarian must confirm it; check your appointment workspace for updates.</p>}{q.appointment==="error"&&<p role="alert">Appointment request could not be sent: {q.detail||"please verify your information and requested time."}</p>}{q.appointment==="invalid"&&<p role="alert">Please enter a valid date and time.</p>}{appointmentOffer&&<section id="request-appointment" className={styles.appointment}><AppointmentRequestForm veterinarianId={v.user_id} feePkr={appointmentOffer.fee_pkr} selectedDate={selectedDate} slots={slots} slotLoadFailed={slotLoadFailed} minDate={pkToday()} maxDate={plusPkDays(pkToday(),90)}/></section>}</div></section><SiteFooter/></main>
}
