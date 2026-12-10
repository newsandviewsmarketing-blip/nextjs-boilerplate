"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentIdentity } from "@/lib/auth";
import { isAppointmentId } from "@/lib/appointment-input";
import { profileNameProblem } from "@/lib/profile-name";
import {PRACTICE_AREAS,SPECIALIZATIONS} from "@/lib/registration-categories";

function value(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function message(kind: "error" | "message", text: string) {
  return `/dashboard?section=account&${kind}=${encodeURIComponent(text)}`;
}

export async function updateProfileAction(formData: FormData) {
  const identity = await getCurrentIdentity();

  if (!identity) {
    redirect("/login?next=/dashboard");
  }

  const supabase = await createClient();
  const {data:auth,error:authError}=await supabase.auth.getUser();
  if(authError||auth.user?.id!==identity.userId||!auth.user.email_confirmed_at||identity.profile?.account_status!=="active")redirect("/login?next=/dashboard");
  const labId=value(formData,"laboratory_id");
  const labDestination=(kind:"error"|"message",text:string)=>message(kind,text)+(labId?"&lab="+encodeURIComponent(labId):"");
  if(labId||formData.has("laboratory_name")){
    if(identity.profile.primary_role!=="laboratory"||!isAppointmentId(labId)||!value(formData,"laboratory_name")||!value(formData,"lab_city")||!value(formData,"lab_province"))redirect(message("error","Select an owned laboratory and enter its name and location before saving."));
    const {data:owned,error:ownershipError}=await supabase.from("laboratories").select("id").eq("id",labId).eq("owner_id",identity.userId).maybeSingle();
    if(ownershipError||owned?.id!==labId)redirect(message("error","The selected laboratory could not be verified. No changes were saved."));
  }
  const fullName = value(formData, "full_name");
  const nameProblem = profileNameProblem(fullName);
  if (nameProblem) redirect(message("error", nameProblem));
  const phone = value(formData, "phone");
  const city = value(formData, "city");
  const province = value(formData, "province");
  const district = value(formData, "district");
  const tehsil = value(formData, "tehsil");

  if (!fullName) {
    redirect(
      message(
        "error",
        "Full name is required.",
      ),
    );
  }

  const { data: savedProfile,error: profileError } = await supabase
    .from("profiles")
    .update({
      full_name: fullName,
      phone: phone || null,
      city: city || null,
      province: province || null,
      district: district || null,
      tehsil: tehsil || null,
    })
    .eq("id", identity.userId).select("id").maybeSingle();

  if (profileError || savedProfile?.id!==identity.userId) {
    redirect(
      message(
        "error",
        "Personal profile could not be saved. Please refresh and try again.",
      ),
    );
  }

  if (
    identity.profile?.primary_role ===
    "veterinarian"
  ) {
    const pvmcNumber=value(formData,"pvmc_number");
    if(!pvmcNumber) redirect(message("error","PVMC registration number is required to save a veterinarian profile. For a student or allied professional, contact support to correct the account category."));
    const mainSector=value(formData,"veterinary_sector");
    const extraAreas=formData.getAll("practice_areas").map(String).filter(x=>(PRACTICE_AREAS as readonly string[]).includes(x));
    const chosenServices=formData.getAll("services").map(String).map(x=>x.trim()).filter(Boolean);
    const services=[...new Set([...chosenServices.filter(x=>!x.startsWith("Practice area: ")),...extraAreas.map(x=>"Practice area: "+x),...(mainSector?["Practice area: "+mainSector]:[])])];
    const baseSpec=value(formData,"specialization");
    const otherSpecs=formData.getAll("specializations_extra").map(String).filter(x=>(SPECIALIZATIONS as readonly string[]).includes(x));
    const specializations=[...new Set([baseSpec,...otherSpecs].filter(Boolean))].join(", ");

    const { data: savedVet,error } = await supabase
      .from("veterinarian_profiles")
      .update({
        pvmc_number:
          pvmcNumber,

        qualifications:
          value(formData, "qualifications") ||
          null,

        veterinary_sector: value(formData, "veterinary_sector") || null,

        specialization: specializations || null,

        years_experience: Number(
          value(
            formData,
            "years_experience",
          ) || 0,
        ),

        city: city || null,
        province: province || null,
        district: district || null,
        tehsil: tehsil || null,

        services,
      })
      .eq("user_id",identity.userId).select("user_id").maybeSingle();

    if(error||savedVet?.user_id!==identity.userId) redirect(message("error","Personal details saved, but the veterinary record could not be updated. Check your existing registration."));

    // Every veterinarian also has a canonical professional identity.
    // Keep shared location and experience fields synchronized without
    // overwriting the richer LinkedIn-style professional summary.
    const { data: syncedProfessional,error: professionalSyncError } = await supabase
      .from("professional_profiles")
      .update({
        professional_type: "Veterinarian",
        city: city || null,
        province: province || null,
        district: district || null,
        tehsil: tehsil || null,
        years_experience: Number(value(formData, "years_experience") || 0),
      })
      .eq("user_id", identity.userId).select("user_id").maybeSingle();

    if (professionalSyncError||syncedProfessional?.user_id!==identity.userId) {
      redirect(message("error","Personal and veterinary details saved, but the linked professional record could not be synchronized. Please contact support."));
    }
  }

  // Company identity is edited exclusively by its company-scoped editor.
  // Personal account edits never write company records, roles or sectors.

  if (
    [
      "professional",
      "candidate",
    ].includes(
      identity.profile?.primary_role ??
        "",
    )
  ) {
    const skills = value(
      formData,
      "skills",
    )
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const { data:savedProfessional,error } = await supabase
      .from(
        "professional_profiles",
      )
      .update({
        professional_type:
          value(
            formData,
            "professional_type",
          ) ||
          "Animal Health Professional",

        headline:
          value(
            formData,
            "headline",
          ) || null,

        public_summary:
          value(
            formData,
            "public_summary",
          ) || null,

        current_position:
          value(
            formData,
            "current_position",
          ) || null,

        organization_name:
          value(
            formData,
            "organization_name",
          ) || null,

        city: city || null,

        province: province || null,
        district: district || null,
        tehsil: tehsil || null,

        years_experience: Number(
          value(
            formData,
            "years_experience",
          ) || 0,
        ),

        skills,

        profile_visibility:
          value(
            formData,
            "profile_visibility",
          ) ||
          "owner_only",
      })
      .eq("user_id",identity.userId).select("user_id").maybeSingle();

    if(error||savedProfessional?.user_id!==identity.userId)redirect(message("error","Personal details saved, but the professional record could not be updated. Check your existing registration."));
  }

  if (
    identity.profile?.primary_role ===
    "laboratory" && labId
  ) {
    const testsOffered = value(
      formData,
      "tests_offered",
    )
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const speciesServed = value(
      formData,
      "species_served",
    )
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    const { data: savedLab,error } = await supabase
      .from("laboratories")
      .update({
        laboratory_name:
          value(
            formData,
            "laboratory_name",
          ),

        laboratory_type:
          value(
            formData,
            "laboratory_type",
          ) ||
          "Diagnostic Laboratory",

        description:
          value(
            formData,
            "description",
          ) || null,

        technical_head:
          value(
            formData,
            "technical_head",
          ) || null,

        city: value(formData,"lab_city") || null,
        province: value(formData,"lab_province") || null,
        district: value(formData,"lab_district") || null,
        tehsil: value(formData,"lab_tehsil") || null,

        address:
          value(
            formData,
            "address",
          ) || null,

        public_phone:
          value(
            formData,
            "public_phone",
          ) || null,

        public_email:
          value(
            formData,
            "public_email",
          ) || null,

        website:
          value(
            formData,
            "website",
          ) || null,

        working_hours:
          value(
            formData,
            "working_hours",
          ) || null,

        emergency_service:
          formData.get(
            "emergency_service",
          ) === "on",

        tests_offered:
          testsOffered,

        species_served:
          speciesServed,
      })
      .eq("id",labId).eq("owner_id",identity.userId).select("id").maybeSingle();

    if (error||savedLab?.id!==labId) {
      revalidatePath("/dashboard");
      redirect(labDestination("error","Personal contact details saved, but the selected laboratory could not be saved. Check your facility access and retry."));
    }
    revalidatePath("/dashboard/laboratory");
  }

  revalidatePath(
    "/dashboard",
  );

  redirect(
    labDestination("message",labId?"Personal and selected laboratory details saved.":"Profile saved successfully."),
  );
}
