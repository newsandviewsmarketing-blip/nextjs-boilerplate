import { createHash } from "node:crypto";
import { matchRegistrationInstitution } from "@/lib/registration-institutions";
import type { createClient } from "@/lib/supabase/server";

type Db = Awaited<ReturnType<typeof createClient>>;
type Education = { degree: string; institution: string; institutionSource?: string };

function keyText(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function degreeKey(degree: string) {
  const text = keyText(degree);
  return text === "doctor of veterinary medicine" || text.replace(/[.\s]/g, "") === "dvm" ? "dvm" : text;
}

function canonicalInstitutionName(institution: string, source?: string) {
  const name = institution.trim();
  // Source metadata never overrides or supplies the submitted institution name.
  const known = source === "international" ? undefined : matchRegistrationInstitution(name);
  return known ? { name: known.name, key: "pvmc:" + known.id } : { name, key: "text:" + keyText(name) };
}

function educationKey(degree: string, institutionKey: string) {
  return JSON.stringify([degreeKey(degree), institutionKey]);
}

function registrationEducationId(owner: string, identity: string) {
  const hex = createHash("sha256")
    .update(JSON.stringify(["vetconnect:registration-education:v1", owner, identity]))
    .digest("hex");
  const variant = ((parseInt(hex[16], 16) & 3) | 8).toString(16);
  return [hex.slice(0, 8), hex.slice(8, 12), "8" + hex.slice(13, 16),
    variant + hex.slice(17, 20), hex.slice(20, 32)].join("-");
}

const textValid = (value: string) => value.trim().length > 0 && value.length <= 180 && !/[<>\u0000-\u001f]/.test(value);

/** Collect private career entries only for the authenticated registration owner; existing entries are never rewritten. */
export async function syncOwnedRegistrationEducation(
  supabase: Db, owner: string, submitted: readonly Education[],
): Promise<string | null> {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || auth.user?.id !== owner) return "Sign in to your own account to save career education.";
  if (!submitted.length || submitted.length > 11 ||
      submitted.some(row => !textValid(row.degree) || !textValid(row.institution))) {
    return "Please check your qualifications and awarding institutions.";
  }

  const { data: existing, error: readError } = await supabase.from("professional_education")
    .select("degree,institution").eq("professional_user_id", owner);
  if (readError) return "Unable to check your saved career education. Please try again.";
  const seen = new Set((existing ?? []).flatMap(row =>
    typeof row.degree === "string" && typeof row.institution === "string"
      ? [educationKey(row.degree, canonicalInstitutionName(row.institution).key)] : []
  ));

  const fresh = submitted.flatMap(row => {
    const institution = canonicalInstitutionName(row.institution, row.institutionSource);
    const key = educationKey(row.degree, institution.key);
    if (seen.has(key)) return [];
    seen.add(key);
    return [{
      id: registrationEducationId(owner, key),
      professional_user_id: owner,
      degree: row.degree.trim(),
      institution: institution.name,
      is_current: false,
      visibility: "owner_only",
    }];
  });
  if (!fresh.length) return null;
  // Existing PK resolves concurrent registration retries without updating a single existing field.
  const { error } = await supabase.from("professional_education")
    .upsert(fresh, { onConflict: "id", ignoreDuplicates: true });
  return error ? "Unable to save your private career education. Please try again." : null;
}
