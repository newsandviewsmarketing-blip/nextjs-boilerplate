import { parseCompanyBusinessBasics, parseRegistrationSegments, parseRegistrationSectorSelection } from "@/lib/company-registration-segments";
import {parseCompanyClassification} from "@/lib/company-classification";
import {isApprovedPakistanCity} from "@/lib/approved-city";
import {isPakistanLocationInProvince} from "@/lib/pakistan-locations";
import {createClient} from "@/lib/supabase/server";
import {syncOwnedRegistrationEducation} from "@/lib/registration-education";
import {PRACTICE_AREAS,SPECIALIZATIONS,PROFESSIONAL_CATEGORIES} from "@/lib/registration-categories";

type Db=Awaited<ReturnType<typeof createClient>>;
type Metadata=Record<string,unknown>;
const str=(m:Metadata,k:string,size=180)=>typeof m[k]==="string"?(m[k] as string).trim().slice(0,size):"";
const safeList=(m:Metadata,key:string,options:readonly string[])=>Array.isArray(m[key])?
 [...new Set(m[key].filter((x:unknown)=>typeof x==="string"&&options.includes(x)))] as string[]:[];
const textList=(m:Metadata,key:string,max=120)=>Array.isArray(m[key])?
 [...new Set(m[key].filter((x:unknown)=>typeof x==="string").map((x:string)=>x.trim()).filter((x:string)=>x.length>0&&x.length<=max&&!/[<>\u0000-\u001f]/.test(x)))].slice(0,30):[];
export function registrationDraftMetadata(metadata:Metadata, saved:unknown):Metadata {
  return saved && typeof saved==="object" && !Array.isArray(saved)
    ? {...metadata,...saved as Metadata} : {...metadata};
}
export async function persistRegisteredCategoryDetails(supabase:Db,userId:string,meta:Metadata,
  {replaceSavedDetails=false}:{replaceSavedDetails?:boolean}={}):Promise<string|null>{
  // Called after authenticated OTP/confirmation, for profile content only.
  // Self-editable auth metadata MUST NEVER confer staff permissions or PVMC approval.
  const {data:record,error:statusError}=await supabase.from("profiles").select("primary_role").eq("id",userId).maybeSingle();
  if(statusError||!record)return "Registration account could not be loaded.";
  const role=record.primary_role;
  const {data:saved,error:savedError}=await supabase.from("registration_profile_details")
    .select("category_details").eq("user_id",userId).maybeSingle();
  if(savedError)return "Unable to load your saved registration details. Please try again.";
  if(!replaceSavedDetails)meta=registrationDraftMetadata(meta,saved?.category_details);
  const province=str(meta,"province",120), city=str(meta,"city",120);
  if(province && city && !isPakistanLocationInProvince(city,province) && !(role==="company" && await isApprovedPakistanCity(supabase,city,province)))
    return "Saved province and city do not match. Contact support to correct your registration.";
  const degrees=meta.additional_qualifications??[],institutions=meta.additional_institutions??[];
  if(!Array.isArray(degrees)||!Array.isArray(institutions)||degrees.length>10||degrees.length!==institutions.length||
    [...degrees,...institutions].some(value=>typeof value!=="string"||!value.trim()||value.length>180||/[<>\u0000-\u001f]/.test(value)))
    return "Please check each additional degree and its awarding institution.";
  const allowedKeys=[
    "province","city","institution_source","additional_qualifications","additional_institutions","additional_institution_sources","pvmc_number_pending",
    "experience_years","current_designation","current_workplace","professional_summary",
    "pvmc_number","pvmc_declaration","pvmc_declaration_version","pvmc_declared_at","qualifications","institution","practice_areas","specializations","specialization_other",
    "student_track","highest_qualification","study_program","student_college_registration_number",
    "pvmc_student_reference","academic_year","career_interest","professional_type","professional_types",
    "industry_sector","industry_sectors","organization_name","facility_type","company_type","company_types",
    "company_registration_number","facility_address","responsible_veterinarian","clinic_cities",
    "laboratory_type","laboratory_registration_number","tests_offered","lab_location","customer_type","animal_interest"
  ];
  const categoryDetails:Metadata={};
  for(const key of allowedKeys){
    const value=meta[key];
    if(typeof value==="string"&&value.length<=250)categoryDetails[key]=value;
    else if(Array.isArray(value)&&value.length<=30&&value.every(item=>typeof item==="string"&&item.length<=180))
      categoryDetails[key]=["additional_qualifications","additional_institutions","additional_institution_sources"].includes(key)
        ? value.map((item:string)=>item.trim())
        : [...new Set(value.map((item:string)=>item.trim()).filter(Boolean))];
  }
  // This is an owner preference only. It never confers public visibility, a role or PVMC approval.
  // Omit absent/malformed legacy metadata instead of silently opting existing accounts in or out.
  if(role==="veterinarian" && typeof meta.offer_veterinary_services==="boolean")
    categoryDetails.offer_veterinary_services=meta.offer_veterinary_services;
  // Preserve validated classification in the private pending registration only.
  // Canonical company assignment must occur through the approved company workflow.
  if (role === "company" && meta.company_segments !== undefined) {
    const segments = typeof meta.company_segments === "string" ? parseRegistrationSegments(meta.company_segments) : null;
    if (!segments) return "Please check your company products and services before saving.";
    categoryDetails.company_segments = JSON.stringify(segments);
    categoryDetails.industry_sectors = [...new Set(segments.map(row => row.sector))];
    categoryDetails.industry_sector = (categoryDetails.industry_sectors as string[])[0];
  }
  if (role === "company" && meta.company_sector_selection !== undefined) {
    const selection = typeof meta.company_sector_selection === "string" ? parseRegistrationSectorSelection(meta.company_sector_selection) : null;
    if (!selection) return "Please check your company sectors and subsectors before saving.";
    categoryDetails.company_sector_selection = JSON.stringify(selection);
    categoryDetails.industry_sectors = selection.map(row => row.sector);
    categoryDetails.industry_sector = selection[0].sector;
  }
  if(role==="company" && meta.company_classification !== undefined && meta.company_classification !== ""){
    const raw=meta.company_classification;
    const classification=typeof raw==="string" ? parseCompanyClassification(raw) : null;
    if(!classification)return "Please check your company classification before saving.";
    categoryDetails.company_classification=JSON.stringify(classification);
    categoryDetails.industry_sector=classification[0].sector;
    categoryDetails.industry_sectors=classification.map(row=>row.sector);
  }
  if (role === "company" && meta.company_business_basics !== undefined) {
    const basics = typeof meta.company_business_basics === "string" ? parseCompanyBusinessBasics(meta.company_business_basics) : null;
    if (!basics) return "Please check your business sectors and categories before saving.";
    categoryDetails.company_business_basics = JSON.stringify(basics);
    categoryDetails.industry_sectors = basics.map(row => row.sector);
    categoryDetails.industry_sector = basics[0].sector;
  }
  // Resolve sector/specialization canonical IDs using trusted active master data.
  // Names are retained for backward compatibility; no user-supplied ID is trusted.
  const sectorLabels = [...new Set([
    ...textList(categoryDetails,"practice_areas"),
    ...textList(categoryDetails,"industry_sectors"),
    str(categoryDetails,"industry_sector")
  ].filter(Boolean))];
  const specializationLabels = [...new Set(textList(categoryDetails,"specializations").filter(Boolean))];
  if (sectorLabels.length || specializationLabels.length) {
    const {data:references,error:referenceError} = await supabase
      .from("master_data_items").select("id,category,label")
      .in("category",["veterinary_sector","veterinary_specialization"])
      .eq("is_active",true);
    if(referenceError)return "Unable to resolve current sector and specialization references: "+referenceError.message;
    const match=(category:string,labels:string[])=>labels.map(label=>{
      const key=label.toLocaleLowerCase("en").trim();
      return references?.find(item=>item.category===category && item.label?.toLocaleLowerCase("en").trim()===key)?.id ?? null;
    }).filter((value):value is string=>Boolean(value));
    categoryDetails.sector_ids=[...new Set(match("veterinary_sector",sectorLabels))];
    categoryDetails.subcategory_ids=[...new Set(match("veterinary_specialization",specializationLabels))];
  }
  const {error:detailsError}=await supabase.from("registration_profile_details").upsert(
    {user_id:userId,category_details:categoryDetails},
    {onConflict:"user_id"}
  );
  if(detailsError)return "Unable to securely save your registration details: "+detailsError.message;
  if(province && city){
    const {error}=await supabase.from("profiles").update({province,city}).eq("id",userId);
    if(error)return "Unable to save your province and city: "+error.message;
  }
  if(role==="veterinarian"){
    const pvmc=str(meta,"pvmc_number",70);
    const areas=safeList(meta,"practice_areas",PRACTICE_AREAS);
    const specs=safeList(meta,"specializations",SPECIALIZATIONS);
    const specialOther=str(meta,"specialization_other",120);
    const qualification=str(meta,"qualifications",120);
    const institution=str(meta,"institution",180);
    if((!pvmc&&str(meta,"pvmc_number_pending")!=="true")||!areas.length||!qualification||!institution)return "Your veterinary registration is missing a PVMC number, qualification, awarding institution or practice area.";
    const credentialLabel=institution?qualification+" — "+institution:qualification;
    const allQualifications=[credentialLabel,...textList(meta,"additional_qualifications",180)].join(", ");
    const {error}=await supabase.from("veterinarian_profiles").update({
      pvmc_number:pvmc||null, qualifications:allQualifications,
      veterinary_sector:areas[0],specialization:[...specs,...(specialOther?[specialOther]:[])].join(", ")||null,
      services:areas.map(x=>"Practice area: "+x),
    }).eq("user_id",userId);
    if(error)return "Unable to save veterinary profile details: "+error.message;
    const extraSources=Array.isArray(meta.additional_institution_sources)?meta.additional_institution_sources:[];
    const educationError=await syncOwnedRegistrationEducation(supabase,userId,[
      {degree:qualification,institution,institutionSource:str(meta,"institution_source",120)},
      ...degrees.map((degree,index)=>({
        degree:String(degree),
        institution:String(institutions[index]),
        institutionSource:typeof extraSources[index]==="string"?extraSources[index]:undefined,
      })),
    ]);
    if(educationError)return educationError;
  }else if(role==="professional"||role==="candidate"){
    const track=str(meta,"student_track",36);
    const student=role==="candidate"&&track&&track!=="job_seeker";
    const label=student?track==="dvm_student"?"DVM Student":track==="postgraduate_student"?"Postgraduate Student":"PhD Student":
      role==="candidate"?"Job Seeker":str(meta,"professional_type")||"Allied Professional";
    const institution=str(meta,"institution",180);
    const qualification=student?str(meta,"study_program",180):str(meta,"highest_qualification",180);
    const interest=str(meta,"career_interest",180);
    const selectedFields=[
      ...safeList(meta,"professional_types",PROFESSIONAL_CATEGORIES),
      str(meta,"professional_type",100),
    ].filter(Boolean);
    const sectors=[
      ...safeList(meta,"industry_sectors",PRACTICE_AREAS),
      str(meta,"industry_sector",120),
    ].filter(Boolean);
    const expertise=[str(meta,"specialization_other",120),interest].filter(Boolean);
    const skills=[...new Set([...selectedFields,...sectors,...expertise].map(x=>x.trim()).filter(Boolean))];
    const {error}=await supabase.from("professional_profiles").update({
      professional_type:label,
      organization_name:student?institution:str(meta,"organization_name"),
      headline:student?str(meta,"study_program")||label:role==="candidate"?(interest||"Job Seeker"):str(meta,"specialization_other"),
      skills,
      profile_visibility:"owner_only",
    }).eq("user_id",userId);
    if(error)return "Unable to save professional onboarding details: "+error.message;
    // Store the qualification and institution in the normalized education record
    // so the reviewer can see the submitted credential after OTP confirmation.
    if(qualification){
      const {data:educationRows,error:educationReadError}=await supabase.from("professional_education")
        .select("id").eq("professional_user_id",userId).eq("degree",qualification).eq("institution",institution||"");
      if(educationReadError)return "Could not verify the saved education record: "+educationReadError.message;
      if(!educationRows?.length){
        const {error:educationInsertError}=await supabase.from("professional_education").insert({
          professional_user_id:userId,degree:qualification,institution:institution||null,
          field_of_study:str(meta,"industry_sector",120)||str(meta,"study_program",180)||null,
          is_current:Boolean(student),visibility:"owner_only"
        });
        if(educationInsertError)return "Unable to save the submitted education details: "+educationInsertError.message;
      }
    }
    const additionalDegrees=Array.isArray(meta.additional_qualifications)
      ? meta.additional_qualifications.map(value=>typeof value==="string"?value.trim():"") : [];
    const additionalInstitutions=Array.isArray(meta.additional_institutions)?meta.additional_institutions:[];
    for(const [index,degree] of additionalDegrees.entries()){
      if(!degree || degree.length>180)continue;
      const awarding=typeof additionalInstitutions[index]==="string"?String(additionalInstitutions[index]).slice(0,180):"";
      const {data:existing,error:readError}=await supabase.from("professional_education").select("id")
        .eq("professional_user_id",userId).eq("degree",degree).eq("institution",awarding);
      if(readError)return "Could not check additional education: "+readError.message;
      if(!existing?.length){
        const {error}=await supabase.from("professional_education").insert({professional_user_id:userId,
          degree,institution:awarding,is_current:false,visibility:"owner_only"});
        if(error)return "Unable to save additional education: "+error.message;
      }
    }
    // Student registration numbers are PRIVATE credential records, never public skills or CV text.
    // Do not treat university and PVMC student references as RVMP practitioner licence numbers.
    if(student){
      const institution=str(meta,"institution");
      const collegeNumber=str(meta,"student_college_registration_number",75);
      const studentPvmc=str(meta,"pvmc_student_reference",75);
      for(const item of [
        {number:collegeNumber,type:"college_university_student_number"},
        {number:studentPvmc,type:"pvmc_student_reference"}
      ]){
        if(!item.number)continue;
        const {data:existing,error:readError}=await supabase.from("professional_credentials")
          .select("id").eq("professional_user_id",userId).eq("credential_type",item.type).eq("credential_number",item.number).limit(1);
        if(readError)return "Could not check private student identifiers: "+readError.message;
        if(existing?.length)continue;
        const {error:insertError}=await supabase.from("professional_credentials").insert({
          professional_user_id:userId,credential_type:item.type,credential_number:item.number,
          issuing_authority:institution||"Institution not provided",
          verification_status:"pending",visibility:"owner_only"
        });
        if(insertError)return "Unable to save student registration identifier: "+insertError.message;
      }
    }
  }
  if(role==="company"){
    const clinic=str(meta,"registration_intent")==="clinic";
    const companyName=str(meta,"organization_name",180);
    // Business details stay in the private registration row until admin approval.
    // A pending company has no active workspace membership and cannot update canonical company tables.
    if(clinic){
      const clinicName=companyName||str(meta,"full_name",180);
      const slug=clinicName.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,80)+"-"+userId.slice(0,8);
      const {data:existingClinic,error:clinicReadError}=await supabase.from("clinics").select("id").eq("owner_id",userId).limit(1).maybeSingle();
      if(clinicReadError)return "Unable to check the clinic profile: "+clinicReadError.message;
      const primaryCity=str(meta,"city",120);
      const additionalCities=textList(meta,"clinic_cities").filter(city=>city.toLowerCase()!==primaryCity.toLowerCase());
      const clinicData={
        clinic_name:clinicName,
        facility_type:str(meta,"facility_type",120)||"Veterinary Clinic",
        city:primaryCity||additionalCities[0]||null,
        other_cities:additionalCities,
        address:str(meta,"facility_address",250)||null,
        registration_number:str(meta,"company_registration_number",180)||null,
        responsible_veterinarian_name:str(meta,"responsible_veterinarian",180)||null,
        responsible_veterinarian_pvmc:str(meta,"pvmc_number",70)||null,
        public_phone:str(meta,"phone",35)||null,
        public_email:str(meta,"email",254)||null,
        verification_status:"pending",
        is_published:false,
      };
      const clinicResult=existingClinic
        ? await supabase.from("clinics").update(clinicData).eq("id",existingClinic.id)
        : await supabase.from("clinics").insert({...clinicData,owner_id:userId,slug});
      if(clinicResult.error)return "Unable to save the clinic profile: "+clinicResult.error.message;
    }
  }
  if(role==="laboratory"){
    const {error}=await supabase.from("laboratories").update({
      laboratory_type:str(meta,"laboratory_type")||null,
      registration_number:str(meta,"laboratory_registration_number",120)||null,
      address:str(meta,"lab_location",250)||null,
      tests_offered:str(meta,"tests_offered",250).split(",").map(x=>x.trim()).filter(Boolean)
    }).eq("owner_id",userId);
    if(error)return "Unable to save laboratory onboarding details: "+error.message;
  }
  return null;
}
