import reference from "../public/data/pvmc-dvm-institutions.json";

export const DVM_INSTITUTIONS = reference.institutions;
export const DVM_INSTITUTIONS_SOURCE = reference.sourceUrl;
export const DVM_INSTITUTIONS_CHECKED_ON = reference.checkedOn;

export function isDvmQualification(value: string): boolean {
  return /\bD\.?\s*V\.?\s*M\.?\b|Doctor of Veterinary Medicine/i.test(value);
}

type Institution = (typeof DVM_INSTITUTIONS)[number];
const aliases: Readonly<Record<string, readonly string[]>> = {
  uaf: [
    "UAF Faisalabad",
    "University of Agriculture Faisalabad UAF",
    "Agriculture University Faisalabad",
  ],
  "uvas-lahore": [
    "UVAS",
    "UVAS Lahore",
    "University of Veterinary and Animal Sciences Lahore UVAS",
    "University of Veterinary and Animal Sciences UVAS Lahore",
  ],
};

function foldInstitution(value: string): string {
  return value.normalize("NFKC").toLowerCase().replaceAll("&", " and ").replace(/[^\p{L}\p{N}]+/gu, "");
}

export function matchRegistrationInstitution(value: string): Institution | undefined {
  const folded = foldInstitution(value);
  if (!folded) return undefined;
  const matches = DVM_INSTITUTIONS.filter((item) =>
    [item.id, item.name, ...(aliases[item.id] ?? [])].some((label) => foldInstitution(label) === folded),
  );
  return matches.length === 1 ? matches[0] : undefined;
}

export function registrationInstitution(form: FormData, key: string, degree: string): {
  institution?: string; source?: string; error?: string;
} {
  const text = (name: string) => String(form.get(name) ?? "").trim();
  const valid = (value: string) => value.length > 0 && value.length <= 180 && !/[<>\u0000-\u001f]/.test(value);
  const known = (item: Institution) => ({ institution: item.name, source: "pvmc:" + item.id });
  const choice = text(key + "_choice");
  const institution = text(key);
  const dvm = isDvmQualification(degree);

  if (choice === "__other__" || choice === "__international__") {
    if (!valid(institution)) return { error: "Enter the full name of your other or international institution." };
    // Keep an explicitly international entry literal. An Other entry can resolve a known local alias.
    const alias = choice === "__other__" ? matchRegistrationInstitution(institution) : undefined;
    return alias ? known(alias) : { institution, source: choice === "__international__" ? "international" : "other" };
  }
  if (choice) {
    const listed = valid(choice) ? matchRegistrationInstitution(choice) : undefined;
    if (listed) return known(listed);
    return { error: "Choose a listed institution, or select Other / International and enter its name." };
  }
  if (!dvm) {
    if (!valid(institution)) return { error: "Enter the awarding university or institution." };
    const listed = matchRegistrationInstitution(institution);
    return listed ? known(listed) : { institution, source: "open" };
  }
  return { error: "Choose a DVM institution, or select Other / International and enter its name." };
}
