import { uniqueCities } from "@/lib/city-normalization";
import { loadCompatibleClinicQuery } from "@/lib/public-clinic-compat";
import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "./components/SiteHeader";
import SiteFooter from "./components/SiteFooter";
import SectorJobSlider,{type CurrentJobSlide} from "./components/SectorJobSlider";
import HomeMarketLanes,{type HomeCompany,type HomeProduct} from "./components/HomeMarketLanes";
import HomeQuickSearch from "./components/HomeQuickSearch";
import HomeAdPlacement from "./components/HomeAdPlacement";
import HomeExpertise, {type HomeVet, type HomeClinic, type HomeProfessional, type OnlineClinic} from "./components/HomeExpertise";
import HomeDirectories from "./components/HomeDirectories";
import "./home-focused.css";
import {isSupabaseConfigured} from "@/lib/supabase/config";
import {createClient} from "@/lib/supabase/server";

export const metadata: Metadata = {
  alternates: { canonical: "https://www.vetconnect.com.pk/" },
};

export const dynamic="force-dynamic";
async function loadVerifiedCurrentJobs():Promise<CurrentJobSlide[]>{
 if(!isSupabaseConfigured())return [];
 const supabase=await createClient();
 const [{data:listed,error},{data:sectors}]=await Promise.all([
  supabase.from("public_jobs").select("id,slug,title,sector,city,province,employment_type,company_name,deadline").limit(100),
  supabase.from("master_data_items").select("label").eq("category","job_sector").eq("is_active",true)
 ]);
 if(error||!listed?.length)return [];
 const approvedSectors=new Set((sectors??[]).map(s=>s.label.toLowerCase()));
 const today=new Date().toISOString().slice(0,10);
 const filtered=listed.filter(job=>!job.deadline||job.deadline>=today);
 if(!filtered.length)return [];
 const {data:dates}=await supabase.from("jobs").select("id,created_at").in("id",filtered.map(j=>j.id));
 const timestamps=new Map((dates??[]).map(x=>[x.id,x.created_at]));
 const current=filtered.sort((a,b)=>String(timestamps.get(b.id)||"").localeCompare(String(timestamps.get(a.id)||""))).slice(0,10);
 // Read image metadata only for published jobs already returned by public_jobs.
 // The route itself enforces approval and publication before serving any image.
 const {data:media,error:mediaError}=await supabase.from("jobs")
  .select("id,advert_image_path,advert_image_mime,is_published,verification_status")
  .in("id",current.map(job=>job.id));
 const imageById=new Map((mediaError?[]:(media??[])).map(row=>[row.id,
  Boolean(row.advert_image_path && row.is_published && row.verification_status==="approved" &&
   ["image/jpeg","image/png","image/webp"].includes(row.advert_image_mime??""))]));
 return current.map(job=>({
   id:job.id,slug:job.slug,title:job.title,
   sector:job.sector && approvedSectors.has(job.sector.trim().toLowerCase()) ? job.sector.trim() : "Other sectors",
   company_name:job.company_name,location:job.city||job.province||"Pakistan",
   employment_type:job.employment_type,image_available:imageById.get(job.id)??false
  }));
}
async function loadHomepageMarket():Promise<{companies:HomeCompany[];products:HomeProduct[]}>{
 if(!isSupabaseConfigured())return {companies:[],products:[]};
 const supabase=await createClient();
 const [companyResult,productResult]=await Promise.all([
  supabase.from("public_company_directory").select("id,user_id,company_name,city,logo_url").order("company_name").limit(16),
  supabase.from("products").select("slug,product_name,category,image_url,company_id,company_user_id").eq("verification_status","approved").eq("is_published",true).order("created_at",{ascending:false}).limit(16)
 ]);
 const companyRows=companyResult.error?[]:companyResult.data??[];
 const companies:HomeCompany[]=companyRows.map(row=>({
  id:String(row.id),name:String(row.company_name),city:row.city??null,logo:row.logo_url??null
 }));
 const productRows=productResult.error?[]:productResult.data??[];
 const companyIds=[...new Set(productRows.map(row=>row.company_id).filter((id):id is string=>typeof id==="string"))];
 const legacyIds=[...new Set(productRows.map(row=>row.company_user_id).filter((id):id is string=>typeof id==="string"))];
 const [canonical,legacy]=await Promise.all([
  companyIds.length?supabase.from("public_company_directory").select("id,company_name").in("id",companyIds):Promise.resolve({data:[]}),
  legacyIds.length?supabase.from("public_companies").select("user_id,company_name").in("user_id",legacyIds):Promise.resolve({data:[]})
 ]);
 const companyById=new Map((canonical.data??[]).map(row=>[row.id,row.company_name]));
 const companyByUser=new Map((legacy.data??[]).map(row=>[row.user_id,row.company_name]));
 const products:HomeProduct[]=productRows.filter(row=>row.slug&&row.product_name).map(row=>({
  slug:String(row.slug),name:String(row.product_name),category:row.category??null,image:row.image_url??null,
  company:companyById.get(row.company_id??"")??companyByUser.get(row.company_user_id??"")??"Company listing"
 }));
 return {companies,products};
}
async function loadHomepageExpertise():Promise<{vets:HomeVet[];clinics:HomeClinic[];professionals:HomeProfessional[];onlineClinics:OnlineClinic[]}>{
 const empty={vets:[],clinics:[],professionals:[],onlineClinics:[]};
 if(!isSupabaseConfigured())return empty;
 const supabase=await createClient();
 const [accountVets,assistedVets,clinics,accountPros,assistedPros]=await Promise.all([
  supabase.from("public_veterinarians").select("user_id,full_name,city,veterinary_sector,specialization,image_url,pvmc_verified,profile_verified").eq("profile_verified",true).eq("pvmc_verified",true).limit(40),
  supabase.from("public_managed_veterinarians").select("user_id,full_name,city,veterinary_sector,specialization,image_url,pvmc_verified,profile_verified").eq("profile_verified",true).eq("pvmc_verified",true).limit(12),
  supabase.from("public_clinics").select("id,slug,clinic_name,city,facility_type,logo_url,species,profile_verified").eq("profile_verified",true).limit(40),
  supabase.from("public_professionals").select("slug,full_name,professional_type,city,image_url,profile_verified").eq("profile_verified",true).limit(12),
  supabase.from("public_managed_professionals").select("slug,full_name,professional_type,city,image_url,profile_verified").eq("profile_verified",true).limit(12)
 ]);
 const vets=new Map<string,HomeVet>();
 for(const row of [...(accountVets.data??[]),...(assistedVets.data??[])]){
  if(row.user_id&&row.full_name&&row.profile_verified&&row.pvmc_verified)
   vets.set(row.user_id,{user_id:row.user_id,full_name:row.full_name,city:row.city,veterinary_sector:row.veterinary_sector,specialization:row.specialization,image_url:row.image_url,pvmc_verified:true});
 }
 const pros=new Map<string,HomeProfessional>();
 for(const row of [...(accountPros.data??[]),...(assistedPros.data??[])]){
  if(row.slug&&row.full_name&&row.profile_verified)
   pros.set(row.slug,{slug:row.slug,full_name:row.full_name,professional_type:row.professional_type,city:row.city,image_url:row.image_url});
 }
 const {data:teleCatalog}=await supabase.from("service_catalog").select("id").eq("slug","tele-veterinary-consultation").eq("is_active",true).limit(1);
 const teleId=teleCatalog?.[0]?.id;
 const {data:teleServices}=teleId?await supabase.from("clinic_services").select("clinic_id").eq("service_id",teleId).eq("is_public",true).eq("is_active",true).eq("booking_enabled",true):{data:[] as {clinic_id:string}[]};
 const teleClinicIds=new Set((teleServices??[]).map(row=>row.clinic_id));
 const approvedClinics=(clinics.data??[]).filter(row=>row.slug&&row.clinic_name&&row.profile_verified);
 // Sort by objective public-profile completeness, not clinical skill or popularity.
 // A profile photo is optional; missing one must not exclude a professional.
 const profileCompleteness=(vet:HomeVet)=>[vet.city,vet.veterinary_sector,vet.specialization,vet.image_url].filter(value=>typeof value==="string"&&value.trim().length>0).length;
 const sortedVets=[...vets.values()].sort((a,b)=>profileCompleteness(b)-profileCompleteness(a)||a.full_name.localeCompare(b.full_name));
 return {vets:sortedVets.slice(0,24),
   clinics:approvedClinics.slice(0,8).map(row=>({slug:row.slug,clinic_name:row.clinic_name,city:row.city,facility_type:row.facility_type,logo_url:row.logo_url,species:row.species??[]})),
   onlineClinics:approvedClinics.filter(row=>teleClinicIds.has(row.id)).map(row=>({slug:row.slug,clinic_name:row.clinic_name,city:row.city,logo_url:row.logo_url})),
   professionals:[...pros.values()].slice(0,8)};
}

type QuickSearchOptions = {
 vet: { cities:string[]; sectors:string[] };
 clinics: { cities:string[]; types:string[] };
 professionals: { cities:string[]; types:string[] };
 marketplace: { cities:string[]; sectors:string[] };
 jobs: { cities:string[]; sectors:string[] };
};
const cleanOptions=(values:(string|null|undefined)[]):string[]=>[...new Set(values.map(value=>value?.trim()??"").filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const cleanCityOptions=uniqueCities;
async function loadHomeQuickSearchOptions():Promise<QuickSearchOptions>{
 const empty:QuickSearchOptions={
  vet:{cities:[],sectors:[]},clinics:{cities:[],types:[]},
  professionals:{cities:[],types:[]},marketplace:{cities:[],sectors:[]},jobs:{cities:[],sectors:[]}
 };
 if(!isSupabaseConfigured())return empty;
 const supabase=await createClient();
 // Read only published/approved public directory sources. No private location or account tables.
 const [vets,managedVets,clinics,pros,managedPros,companies,legacyCompanies,products,jobs]=await Promise.all([
  supabase.from("public_veterinarians").select("city,veterinary_sector").eq("profile_verified",true).eq("pvmc_verified",true).limit(2000),
  supabase.from("public_managed_veterinarians").select("city,veterinary_sector").eq("profile_verified",true).eq("pvmc_verified",true).limit(2000),
  loadCompatibleClinicQuery(fields => supabase.from("public_clinics")
    .select(fields.includes("other_cities") ? "city,facility_type,other_cities" : "city,facility_type")
    .eq("profile_verified",true).limit(2000)),
  supabase.from("public_professionals").select("city,professional_type").eq("profile_verified",true).limit(2000),
  supabase.from("public_managed_professionals").select("city,professional_type").eq("profile_verified",true).limit(2000),
  supabase.from("public_company_directory").select("city").limit(2000),
  supabase.from("public_companies").select("city").limit(2000),
  supabase.from("products").select("sector,sectors").eq("verification_status","approved").eq("is_published",true).limit(2000),
  supabase.from("public_jobs").select("id,city,sector,deadline").limit(2000)
 ]);
 const vetRows=[...(vets.data??[]),...(managedVets.data??[])];
 const clinicRows=(clinics.data??[]) as unknown as {city:string|null; facility_type:string|null; other_cities?:string[]|null}[];
 const proRows=[...(pros.data??[]),...(managedPros.data??[])];
 const currentDate=new Date().toISOString().slice(0,10);
 const openJobs=(jobs.data??[]).filter(job=>!job.deadline||job.deadline>=currentDate);
 const {data: jobAreas}=openJobs.length ? await supabase.from("job_coverage_areas")
   .select("city,district").in("job_id",openJobs.slice(0,100).map(job=>job.id)) : {data:null};
 return {
  vet:{cities:cleanCityOptions(vetRows.map(v=>v.city)),sectors:cleanOptions(vetRows.map(v=>v.veterinary_sector))},
  clinics:{cities:cleanCityOptions(clinicRows.flatMap(c=>[c.city,...(c.other_cities??[])])),
   types:cleanOptions(clinicRows.map(c=>c.facility_type))},
  professionals:{cities:cleanCityOptions(proRows.map(p=>p.city)),types:cleanOptions(proRows.map(p=>p.professional_type))},
  marketplace:{cities:cleanCityOptions([...(companies.data??[]),...(legacyCompanies.data??[])].map(c=>c.city)),
   sectors:cleanOptions((products.data??[]).flatMap(p=>[p.sector,...(p.sectors??[])]))},
  jobs:{cities:cleanCityOptions([...openJobs.map(j=>j.city), ...(jobAreas??[]).flatMap(area=>[area.city,area.district])]),sectors:cleanOptions(openJobs.map(j=>j.sector))}
 };
}

export default async function Home() {
 const [currentJobs,market,expertise,searchOptions]=await Promise.all([loadVerifiedCurrentJobs(),loadHomepageMarket(),loadHomepageExpertise(),loadHomeQuickSearchOptions()]);
 return (
    <main className="vc-homepage">
      <SiteHeader />

      <section className="hero vc-home-hero">
        <div className="shell hero-grid">
          <div className="hero-copy">
            <div className="eyebrow"><span/> VETCONNECT PAKISTAN</div>
            <h1>Find veterinary care and animal-health services <em>near you.</em></h1>
            <p className="hero-lead">Search by city, animal sector or expertise. Explore veterinarian profiles, clinics, professionals, products and jobs across Pakistan.</p>
            <div className="hero-actions">
              <Link href="/vets" className="button button-primary">Find a Veterinarian</Link>
              <Link href="/jobs" className="button button-secondary">Browse Jobs</Link>
            </div>

          </div>
          <HomeQuickSearch options={searchOptions}/>
        </div>
      </section>
      <HomeExpertise vets={expertise.vets} clinics={expertise.clinics} professionals={expertise.professionals} onlineClinics={expertise.onlineClinics}/>
      <section className="section jobs-featured-below-hero">
        <div className="shell">
          <SectorJobSlider jobs={currentJobs}/>
        </div>
      </section>
      <HomeMarketLanes companies={market.companies} products={market.products}/>
      <HomeDirectories />
      <HomeAdPlacement />
      <SiteFooter />
    </main>
  );
}
