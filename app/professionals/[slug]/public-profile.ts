import { demoProfessionals } from "@/app/demo/review-fixtures";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { PublicProfessional } from "@/lib/directories";

type PublicEducation = {
  id: string;
  degree: string;
  institution: string | null;
  field_of_study: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
};

type PublicExperience = {
  id: string;
  organization_name: string;
  designation: string;
  responsibilities: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  organization_source: string;
};

type PublicCredential = {
  id: string;
  credential_type: string;
  issuing_authority: string | null;
  credential_number: string | null;
};

type ProfessionalPageData = {
  profile: PublicProfessional;
  education: PublicEducation[];
  experience: PublicExperience[];
  credentials: PublicCredential[];
  nonClinicalException?: boolean;
};

export function formatDate(value: string | null) {
  if (!value) return "";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-PK", {
    month: "short",
    year: "numeric",
  });
}

export async function loadProfessional(slug: string): Promise<ProfessionalPageData | null> {
  if (slug.startsWith("demo-")) {
    const entry = demoProfessionals.find(item => item.profile.slug === slug);
    if (entry) return {
      profile: entry.profile,
      education: [{ id: "demo-education", degree: entry.degree, institution: "Demonstration training institution", field_of_study: entry.course, start_date: null, end_date: null, is_current: false }],
      experience: [{ id: "demo-experience", organization_name: entry.organization, designation: entry.role, responsibilities: entry.summary, start_date: "2022-01-01", end_date: null, is_current: true, organization_source: "manual" }],
      credentials: [{ id: "demo-credential", credential_type: entry.course, issuing_authority: "Example training provider", credential_number: null }],
    };
  }
  if (!isSupabaseConfigured()) return null;

  const supabase = await createClient();
  const select =
    "user_id, slug, full_name, professional_type, headline, current_position, organization_name, city, province, years_experience, skills, profile_verified, image_url, public_summary, district, tehsil";

  const [accountResult, managedResult] = await Promise.all([
    supabase
      .from("public_professionals")
      .select(select)
      .eq("slug", slug)
      .maybeSingle(),

    supabase
      .from("public_managed_professionals")
      .select(select)
      .eq("slug", slug)
      .maybeSingle(),
  ]);

  const accountProfile = accountResult.data as PublicProfessional | null;
  const managedProfile = managedResult.data as PublicProfessional | null;

  const profile = accountProfile?.profile_verified ? accountProfile : managedProfile?.profile_verified ? managedProfile : null;
  if (!profile) return null;

  const isManagedProfile = profile === managedProfile;
  const nonClinicalException = profile === accountProfile && profile.user_id === null
    && /^nonclinical-[0-9a-f-]{36}$/i.test(profile.slug);

  if (isManagedProfile || !profile.user_id || profile.is_sample) {
    return {
      profile,
      education: [],
      experience: [],
      credentials: [],
      nonClinicalException,
    };
  }

  const [educationResult, experienceResult, credentialResult] = await Promise.all([
    supabase
      .from("professional_education")
      .select("id, degree, institution, field_of_study, start_date, end_date, is_current")
      .eq("professional_user_id", profile.user_id)
      .eq("visibility", "public")
      .order("is_current", { ascending: false })
      .order("start_date", { ascending: false }),
    supabase
      .from("professional_experience")
      .select("id, organization_name, designation, responsibilities, start_date, end_date, is_current, organization_source")
      .eq("professional_user_id", profile.user_id)
      .eq("visibility", "public")
      .order("is_current", { ascending: false })
      .order("start_date", { ascending: false }),
    supabase
      .from("professional_credentials")
      .select("id, credential_type, issuing_authority, credential_number")
      .eq("professional_user_id", profile.user_id)
      .eq("visibility", "public")
      .eq("verification_status", "approved")
      .order("created_at", { ascending: false }),
  ]);

  return {
    profile,
    education: (educationResult.data ?? []) as PublicEducation[],
    experience: (experienceResult.data ?? []) as PublicExperience[],
    credentials: (credentialResult.data ?? []) as PublicCredential[],
  };
}
