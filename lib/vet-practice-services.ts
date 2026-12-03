export const VET_SERVICE_SECTORS = {
  pets: "Pets",
  poultry: "Poultry",
  dairy: "Dairy",
  livestock: "Livestock",
  aquaculture: "Aquaculture & fisheries",
  agriculture: "Agriculture & farm advisory",
  other: "Other",
} as const;

export const VET_SERVICE_SPECIALTIES: Record<keyof typeof VET_SERVICE_SECTORS, Readonly<Record<string, string>>> = {
  "pets": {
    "surgery": "Surgery",
    "medicine": "Medicine",
    "nutrition": "Nutrition",
    "preventive_care": "Preventive care",
    "other": "Other"
  },
  "poultry": {
    "flock_health": "Flock health",
    "consultancy": "Poultry consultancy",
    "nutrition": "Nutrition",
    "biosecurity": "Biosecurity",
    "other": "Other"
  },
  "dairy": {
    "herd_health": "Herd health",
    "reproduction": "Reproduction",
    "vaccination": "Vaccination",
    "nutrition": "Nutrition",
    "other": "Other"
  },
  "livestock": {
    "herd_health": "Herd health",
    "medicine": "Medicine",
    "reproduction": "Reproduction",
    "vaccination": "Vaccination",
    "nutrition": "Nutrition",
    "other": "Other"
  },
  "aquaculture": {
    "fish_health": "Fish health",
    "production_advisory": "Production advisory",
    "water_quality": "Water quality",
    "nutrition": "Nutrition",
    "other": "Other"
  },
  "agriculture": {
    "farm_advisory": "Farm advisory",
    "farm_management": "Farm management",
    "biosecurity": "Biosecurity",
    "other": "Other"
  },
  "other": {
    "other": "Other"
  }
};

export const VET_SERVICE_DELIVERY_MODES = {
  online: "Online",
  clinic: "At the clinic",
  on_site: "On-site visit",
} as const;

export type VetServiceSector = keyof typeof VET_SERVICE_SECTORS;
export type VetServiceDeliveryMode = keyof typeof VET_SERVICE_DELIVERY_MODES;

export type PublicVetPracticeService = {
  id: string;
  veterinarian_user_id: string;
  service_name: string;
  sector: VetServiceSector;
  specialty: string;
  specialty_other: string | null;
  delivery_mode: VetServiceDeliveryMode;
  price_mode: "exact" | "quote";
  fee_pkr: number | null;
};

export function vetServiceSpecialtyLabel(item: Pick<PublicVetPracticeService, "sector" | "specialty" | "specialty_other">) {
  const specialties = VET_SERVICE_SPECIALTIES[item.sector];
  if (!specialties || !Object.hasOwn(specialties, item.specialty)) return "";
  return item.specialty === "other" ? item.specialty_other ?? specialties.other : specialties[item.specialty];
}

function hasControlCharacters(value: string) {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
}

export function parseVetServiceForm(form: FormData) {
  const serviceName = form.get("service_name");
  const sector = form.get("sector");
  const specialty = form.get("specialty");
  const other = form.get("specialty_other");
  const deliveryMode = form.get("delivery_mode");
  const priceMode = form.get("price_mode");
  const fee = form.get("fee_pkr");
  if (
    typeof serviceName !== "string" ||
    serviceName.trim().length < 3 ||
    serviceName.trim().length > 100 ||
    hasControlCharacters(serviceName) ||
    typeof sector !== "string" ||
    !Object.hasOwn(VET_SERVICE_SECTORS, sector) ||
    typeof deliveryMode !== "string" ||
    !Object.hasOwn(VET_SERVICE_DELIVERY_MODES, deliveryMode) ||
    (priceMode !== "exact" && priceMode !== "quote")
  ) return null;

  const typedSector = sector as VetServiceSector;
  if (typeof specialty !== "string" || !Object.hasOwn(VET_SERVICE_SPECIALTIES[typedSector], specialty)) return null;
  const otherText = typeof other === "string" ? other.trim() : "";
  if (specialty === "other" && (otherText.length < 3 || otherText.length > 60 || typeof other !== "string" || hasControlCharacters(other))) return null;
  if (specialty !== "other" && (typeof other !== "string" ? other !== null : otherText !== "")) return null;

  if (priceMode === "exact" &&
      (typeof fee !== "string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(fee.trim()))
  ) return null;

  return {
    service_name: serviceName.trim(),
    sector: typedSector,
    specialty,
    specialty_other: specialty === "other" ? otherText : null,
    delivery_mode: deliveryMode as VetServiceDeliveryMode,
    price_mode: priceMode,
    fee_pkr: priceMode === "exact" ? Number(String(fee).trim()) : null,
    is_active: form.get("is_active") === "on",
  };
}
