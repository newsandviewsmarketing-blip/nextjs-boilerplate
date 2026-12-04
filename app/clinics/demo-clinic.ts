import type { PublicClinic } from "@/lib/directories";

export const demoClinicSlug = "demo-companion-animal-clinic";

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

export const demoClinics: PublicClinic[] = [
  demoClinic,
  ...[
    { slug: "demo-online-pet-consultation", clinic_name: "VetConnect Demo Online Pet Clinic", city: "Lahore", province: "Punjab", facility_type: "Online consultation", description: "See how pet owners choose remote consultation slots and prepare for follow-up.", services: ["Online consultation", "Follow-up consultation"], species: ["Dogs", "Cats"] },
    { slug: "demo-online-farm-advisory", clinic_name: "VetConnect Demo Online Farm Clinic", city: "Peshawar", province: "Khyber Pakhtunkhwa", facility_type: "Online consultation", description: "Explore example farm advisory services, herd records review and remote appointment slots.", services: ["Farm advisory consultation", "Herd records review"], species: ["Cattle", "Goats"] },
    { slug: "demo-onsite-diagnostics", clinic_name: "VetConnect Demo On-site Diagnostics Clinic", city: "Karachi", province: "Sindh", facility_type: "On-site veterinary clinic", description: "Explore the in-clinic consultation, imaging and follow-up workflow with illustrative fees.", services: ["General consultation", "Diagnostic ultrasound", "Follow-up consultation"], species: ["Dogs", "Cats"] },
  ].map(variant => ({ ...demoClinic, ...variant, district: variant.city, other_cities: [], address: null })),
];

export function demoClinicIsOnline(clinic: PublicClinic) {
  return clinic.facility_type === "Online consultation";
}
