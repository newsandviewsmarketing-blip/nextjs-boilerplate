import type { PublicProfessional } from "@/lib/directories";

export function isDemoPreview() {
  return process.env.VERCEL_ENV === "preview";
}

const people = [
  {
    key: "veterinarian", name: "Dr. Ayesha Demo", type: "Veterinarian", city: "Faisalabad",
    province: "Punjab", role: "Companion animal veterinarian", organization: "Demo Companion Animal Clinic",
    years: 6, degree: "Doctor of Veterinary Medicine", course: "Companion animal practice",
    skills: ["Small animal consultations", "Preventive care", "Clinical records"],
    summary: "Runs the example clinic team, with a focus on consultation workflows, preventive care visits and clear follow-up records for owners.",
    documents: ["Identity checklist", "DVM evidence summary", "PVMC verification checklist"], status: "Approved",
  },
  {
    key: "nutritionist", name: "Sana Demo", type: "Animal nutritionist", city: "Lahore",
    province: "Punjab", role: "Dairy nutrition adviser", organization: "Demo Feed Advisory",
    years: 8, degree: "MSc Animal Nutrition", course: "Dairy ration planning",
    skills: ["Ration review", "Forage evaluation", "Feed quality monitoring"],
    summary: "Illustrates a non-clinical nutrition profile that helps dairy teams review feed records, compare forage quality and plan farm visits.",
    documents: ["Identity checklist", "Degree evidence summary", "Work reference"], status: "Approved",
  },
  {
    key: "feed-quality", name: "Bilal Demo", type: "Feed quality specialist", city: "Karachi",
    province: "Sindh", role: "Feed laboratory quality officer", organization: "Demo Feed Quality Laboratory",
    years: 5, degree: "BS Applied Chemistry", course: "Laboratory quality systems",
    skills: ["Feed sampling", "Laboratory quality assurance", "Traceability"],
    summary: "Demonstrates a feed-quality profile covering sample registration, internal quality checks and reporting for animal-feed operations.",
    documents: ["Identity checklist", "Degree evidence summary", "Laboratory work reference"], status: "Needs correction",
  },
  {
    key: "vaccinator", name: "Hamza Demo", type: "Field vaccinator", city: "Peshawar",
    province: "Khyber Pakhtunkhwa", role: "Field vaccination assistant", organization: "Demo Field Animal Health Team",
    years: 4, degree: "Livestock Assistant Diploma", course: "Cold chain and supervised field work",
    skills: ["Cold-chain logging", "Herd recordkeeping", "Supervised field visits"],
    summary: "Shows a field-support profile for scheduling supervised vaccination visits, maintaining cold-chain records and documenting field activity.",
    documents: ["Identity checklist", "Training evidence summary", "Supervisor reference"], status: "Pending",
  },
] as const;

export const demoProfessionals = people.map(entry => {
  const profile: PublicProfessional = {
    user_id: null, slug: "demo-" + entry.key, full_name: entry.name, professional_type: entry.type,
    headline: entry.role, current_position: entry.role, organization_name: entry.organization,
    city: entry.city, province: entry.province, district: entry.city,
    years_experience: entry.years, skills: [...entry.skills], image_url: null,
    public_summary: entry.summary, profile_verified: false, is_sample: true,
  };
  return { ...entry, profile };
});

export const demoClinicReview = {
  key: "clinic", name: "VetConnect Demo Companion Animal Clinic", type: "Clinic", city: "Faisalabad",
  documents: ["Facility registration checklist", "Responsible veterinarian and PVMC checklist", "Services and rate card", "Hours and appointment slots"],
  status: "Approved",
  href: "/clinics/demo-companion-animal-clinic",
};
