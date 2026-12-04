import VetVerificationBadges from "./VetVerificationBadges";
import Link from "next/link";
import ProfilePhoto from "./ProfilePhoto";
import {initials} from "@/lib/directories";

export type HomeVet = {user_id:string;full_name:string;city:string|null;veterinary_sector:string|null;specialization:string|null;image_url:string|null;pvmc_verified:boolean};
export type HomeClinic = {slug:string;clinic_name:string;city:string|null;facility_type:string|null;logo_url:string|null;species:string[]};
export type HomeProfessional = {slug:string;full_name:string;professional_type:string;city:string|null;image_url:string|null};
export type OnlineClinic = {slug:string;clinic_name:string;city:string|null;logo_url:string|null};

export default function HomeExpertise({vets,clinics,professionals}:{vets:HomeVet[];clinics:HomeClinic[];professionals:HomeProfessional[];onlineClinics:OnlineClinic[]}){
 return <section className="vc-expertise-section" aria-labelledby="vc-expertise-title"><div className="shell">
  <div className="vc-expertise-heading"><span className="section-kicker">CONNECTED VETERINARY SERVICES</span>
   <h2 id="vc-expertise-title">Find the right expertise and services.</h2>
   <p>Browse current public profiles. Online consultation availability depends on participating verified providers. Appointment times require separate confirmation.</p>
  </div>
  <div className="vc-expertise-grid">
   <article className="vc-expertise-feature">
    <Link className="vc-approved-art vc-approved-art-online" href="/vets?consultation=enabled" aria-label="Explore online booking" />
    <div><span className="vc-feature-kicker">VETCONNECT SERVICES</span><h3>Online Booking &amp; Vet Online</h3>
     <p>Discover participating veterinarians with enabled online consultation. Availability is not guaranteed.</p>
     <Link href="/vets?consultation=enabled">Explore online booking →</Link></div>
   </article>
   <article className="vc-expertise-feature">
    <Link className="vc-approved-art vc-approved-art-consultant" href="/professionals" aria-label="Explore professionals" />
    <div><span className="vc-feature-kicker">INDUSTRY & ADVISORY</span><h3>Professionals & Consultants</h3>
     <p>{professionals.length>0?`Explore ${professionals.length} public professional profiles covering research, nutrition, poultry, dairy and industry advisory.`:"Explore veterinary industry, nutrition, poultry, dairy and advisory professionals."}</p>
     <Link href="/professionals">Explore professionals →</Link></div>
   </article>
   <article className="vc-expertise-feature">
    <Link className="vc-approved-art vc-approved-art-clinic" href="/clinics" aria-label="Explore clinics" />
    <div><span className="vc-feature-kicker">CLINICS & PRACTICE</span><h3>Veterinary Clinics</h3>
     <p>{clinics.length>0?`Explore ${clinics.length} approved veterinary clinics with published services, animal species and contact options.`:"Find approved veterinary facilities, services and contact options."}</p>
     <Link href="/clinics">Explore clinics →</Link></div>
   </article>
   <article className="vc-expertise-feature">
    <Link className="vc-approved-art vc-approved-art-lab" href="/labs" aria-label="Explore laboratories" />
    <div><span className="vc-feature-kicker">DIAGNOSTIC SERVICES</span><h3>Diagnostic Laboratories</h3>
     <p>Search the laboratory directory when public approved listings become available.</p>
     <Link href="/labs">Explore laboratories →</Link></div>
   </article>
  </div>
  <div className="vc-home-vet-strip-head"><div><span className="section-kicker">CERTIFIED VETERINARIANS</span><h3>Meet veterinary professionals</h3></div><Link href="/vets">View all veterinarians →</Link></div>
  {vets.length?<div className="vc-home-vet-strip" aria-label="Approved veterinarians; scroll to view more">
   <div className="vc-home-vet-track">
    <div className="vc-home-vet-group">
     {vets.map(vet=><article key={vet.user_id} className="vc-home-vet-mini">
      <Link className="vc-home-vet-mini-photo" aria-label={"View profile for " + vet.full_name} href={"/vets/"+vet.user_id}>
       <ProfilePhoto imageUrl={vet.image_url} name={vet.full_name} fallback={initials(vet.full_name)}/>
      </Link>
      <div>
       <strong><Link href={"/vets/"+vet.user_id}>{vet.full_name}</Link></strong>
       <VetVerificationBadges profileVerified credentialVerified={vet.pvmc_verified} />
       <small>
        {vet.specialization || vet.veterinary_sector || "Veterinarian"}
        {vet.city && <> · <Link href={"/vets?" + new URLSearchParams({ city: vet.city })}>{vet.city}</Link></>}
       </small>
      </div>
     </article>)}
    </div>
   </div>
  </div>:<p className="vc-home-empty-vets">No approved and credential-verified veterinarian profiles are currently listed. <Link href="/vets">Browse directory</Link></p>}
 </div></section>;
}
