import type { PublicClinic } from "@/lib/directories";

export const demoClinicSlug = "demo-companion-animal-clinic";

export function isClinicPreview() {
  return process.env.VERCEL_ENV === "preview";
}

export const demoClinic: PublicClinic = {
  id: null,
  slug: demoClinicSlug,
  clinic_name: "VetConnect Demo Companion Animal Clinic",
  facility_type: "Small Animal Clinic",
  description: "Fictional demonstration profile for a companion animal clinic. See how a clinic can present services, indicative fees, opening hours and its team.",
  city: "Faisalabad",
  district: "Faisalabad",
  province: "Punjab",
  other_cities: ["Jaranwala"],
  address: "Illustrative location · Faisalabad, Punjab",
  public_phone: null,
  public_email: "clinic@example.test",
  website: null,
  working_hours: "Monday–Saturday · 09:00–18:00 PKT",
  emergency_service: false,
  services: ["General consultation", "Vaccination visit", "Diagnostic ultrasound", "Follow-up consultation"],
  species: ["Dogs", "Cats", "Rabbits"],
  profile_verified: false,
  is_sample: true,
};
