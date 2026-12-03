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
    "diagnostics": "Diagnostics & imaging",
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
    "diagnostics": "Diagnostics & imaging",
    "herd_health": "Herd health",
    "reproduction": "Reproduction",
    "vaccination": "Vaccination",
    "nutrition": "Nutrition",
    "other": "Other"
  },
  "livestock": {
    "diagnostics": "Diagnostics & imaging",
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

export const VET_SERVICE_SPECIES: Record<keyof typeof VET_SERVICE_SECTORS, Readonly<Record<string, string>>> = {
  "pets": {
    "dogs": "Dogs",
    "cats": "Cats",
    "rabbits": "Rabbits",
    "pet_birds": "Pet birds",
    "other_pets": "Other pets"
  },
  "poultry": {
    "chickens": "Chickens",
    "ducks": "Ducks",
    "turkeys": "Turkeys",
    "quail": "Quail",
    "other_poultry": "Other poultry"
  },
  "dairy": {
    "cattle": "Cattle",
    "buffalo": "Buffalo",
    "goats": "Goats",
    "sheep": "Sheep"
  },
  "livestock": {
    "cattle": "Cattle",
    "buffalo": "Buffalo",
    "goats": "Goats",
    "sheep": "Sheep",
    "camels": "Camels",
    "equines": "Equines",
    "other_livestock": "Other livestock"
  },
  "aquaculture": {
    "finfish": "Finfish",
    "shrimp": "Shrimp",
    "other_aquatic": "Other aquatic species"
  },
  "agriculture": {
    "not_species_specific": "Not species-specific"
  },
  "other": {
    "not_species_specific": "Not species-specific",
    "other_animals": "Other animals"
  }
};

export const VET_SERVICE_DELIVERY_MODES = {
  online: "Online",
  clinic: "At the clinic",
  home: "Home visit",
  farm: "Farm visit",
  on_site: "Other on-site visit",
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
  categories: string[];
  species: string[];
  delivery_mode: VetServiceDeliveryMode;
  price_mode: "exact" | "quote";
  fee_pkr: number | null;
};

export function vetServiceSpecialtyLabel(item: Pick<PublicVetPracticeService, "sector" | "specialty" | "specialty_other">) {
  const specialties = VET_SERVICE_SPECIALTIES[item.sector];
  if (!specialties || !Object.hasOwn(specialties, item.specialty)) return "";
  return item.specialty === "other" ? item.specialty_other ?? specialties.other : specialties[item.specialty];
}

export function vetServiceCategoryLabels(item: Pick<PublicVetPracticeService, "sector" | "specialty" | "specialty_other"> & { categories?: readonly string[] }) {
  return (item.categories?.length ? item.categories : [item.specialty])
    .map((specialty) => vetServiceSpecialtyLabel({ ...item, specialty }))
    .filter(Boolean);
}

export function vetServiceSpeciesLabels(item: Pick<PublicVetPracticeService, "sector"> & { species?: readonly string[] }) {
  const choices = VET_SERVICE_SPECIES[item.sector];
  return (item.species ?? []).filter((entry) => choices && Object.hasOwn(choices, entry)).map((entry) => choices[entry]);
}

function selectedOptions(values: FormDataEntryValue[], choices: Readonly<Record<string, string>>, max: number): string[] | null {
  if (values.length === 0 || values.length > max) return null;
  const result: string[] = [];
  for (const value of values) {
    if (typeof value !== "string" || !Object.hasOwn(choices, value) || result.includes(value)) return null;
    result.push(value);
  }
  return result;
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
  const categories = selectedOptions(form.getAll("categories"), VET_SERVICE_SPECIALTIES[typedSector], 8);
  const species = selectedOptions(form.getAll("species"), VET_SERVICE_SPECIES[typedSector], 8);
  if (!categories || !species) return null;
  const includesOther = categories.includes("other");
  const otherText = typeof other === "string" ? other.trim() : "";
  if (includesOther && (otherText.length < 3 || otherText.length > 60 || typeof other !== "string" || hasControlCharacters(other))) return null;
  if (!includesOther && (typeof other !== "string" ? other !== null : otherText !== "")) return null;

  if (priceMode === "exact" &&
      (typeof fee !== "string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(fee.trim()))
  ) return null;

  return {
    service_name: serviceName.trim(),
    sector: typedSector,
    specialty: categories[0],
    specialty_other: includesOther ? otherText : null,
    categories,
    species,
    delivery_mode: deliveryMode as VetServiceDeliveryMode,
    price_mode: priceMode,
    fee_pkr: priceMode === "exact" ? Number(String(fee).trim()) : null,
    is_active: form.get("is_active") === "on",
  };
}
