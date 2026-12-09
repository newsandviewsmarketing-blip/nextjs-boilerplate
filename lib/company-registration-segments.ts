export const registrationSectors: Record<string, readonly string[]> = {
  Poultry: ["Broiler", "Layer", "Breeder", "Hatchery", "Backyard Birds", "General Poultry"],
  Dairy: ["Dairy Cattle", "Dairy Buffalo", "Dairy Goats & Sheep", "Milking Operations", "Milk Collection & Chilling", "Dairy Processing", "General Dairy"],
  Livestock: ["Beef Cattle", "Sheep", "Goats", "Camel", "Equine", "General Livestock"],
  "Aquaculture & Fisheries": ["Freshwater Fish", "Shrimp", "Marine Fisheries", "Hatchery", "General Aquaculture"],
  Agriculture: ["Fodder & Forage", "Feed Crops & Grains", "Field Crops", "Horticulture", "Seed & Nursery"],
  "Pets & Companion Animals": ["Dogs", "Cats", "Pet Birds", "Other Companion Animals"],
  "Food Processing & Food Safety": ["Meat", "Eggs", "Dairy Foods", "Seafood", "Food Testing & Quality"],
  "Veterinary & Animal Health Services": ["Clinics & Hospitals", "Field Services", "Diagnostics", "Veterinary Public Health"],
  "One Health": ["Wildlife Health", "Zoonoses", "Environmental Health"],
};

export const registrationOfferings = {
  Product: {
    "Feed & Nutrition": ["Complete Feed", "Feed Ingredients", "Premixes", "Feed Additives", "Feed Enzymes", "Mineral Supplements", "Nutraceuticals", "Aquafeed"],
    "Vaccines & Biologicals": ["Vaccines", "Biologicals"],
    "Veterinary Medicines": ["Veterinary Medicines", "Antibiotics"],
    "Biosecurity & Diagnostics": ["Disinfectants", "Diagnostic Kits"],
    "Genetics & Breeding": ["Semen", "Embryos", "Breeding Stock", "Hatching Eggs", "Day-old Chicks"],
    "Farming & Food": ["Live Birds", "Table Eggs", "Raw Milk", "Fresh Fish", "Packaged Eggs", "Processed Poultry", "Pasteurized Milk", "Dairy Products"],
    "Equipment & Plants": ["Poultry Equipment", "Incubators", "Milking Machines", "Bulk Milk Coolers", "Dairy Processing Plants", "Feed Mill Machinery", "Aquaculture Equipment", "Farm Buildings"],
  },
  Service: {
    "Genetics & Reproduction": ["Artificial Insemination", "IVF", "Embryo Transfer", "Breeding Consultancy", "Contract Hatching", "Hatchery Management"],
    "Farming & Nutrition": ["Feed Formulation", "Ration Balancing", "Nutrition Consultancy", "Contract Growing", "Farm Management", "Flock Monitoring"],
    "Veterinary & Laboratory": ["Veterinary Treatment", "Veterinary Consultation", "Vaccination Services", "Laboratory Testing", "Biosecurity Services"],
    "Processing & Technical": ["Contract Processing", "Grading & Packing", "Cold Chain", "Installation", "Maintenance", "Farm Design & Construction", "Training", "Farm Software"],
  },
} as const;

export const productRoles = ["Own Manufacturer", "Contract Manufacturer", "Brand Owner / Outsourced Production", "Importer", "Exporter", "Distributor", "Wholesaler", "Supplier / Dealer", "Retailer", "Farm / Producer", "Processor"];
export const serviceRoles = ["Service Provider", "Consultant", "Installer / Contractor", "Contract Operator"];

type OfferingKind = keyof typeof registrationOfferings;
export type RegistrationSegment = {
  sector: string;
  subsector: string;
  kind: OfferingKind;
  offering: string;
  roles: string[];
  breed: string;
  coverage: string;
};

function clean(value: unknown, max: number): value is string {
  return typeof value === "string" && value === value.trim() && value.length <= max &&
    !/[<>\u0000-\u001f]/.test(value);
}

export function parseRegistrationSegments(raw: string): RegistrationSegment[] | null {
  if (!raw || raw.length > 12000) return null;
  try {
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.length || rows.length > 20) return null;
    const seen = new Set<string>();
    const segments: RegistrationSegment[] = [];
    for (const row of rows) {
      if (!row || !clean(row.sector, 80) || !row.sector || !clean(row.subsector, 80) || !row.subsector ||
          !clean(row.offering, 100) || !row.offering || !clean(row.breed, 100) || !clean(row.coverage, 100) ||
          (row.kind !== "Product" && row.kind !== "Service") || !Array.isArray(row.roles) || !row.roles.length ||
          new Set(row.roles).size !== row.roles.length ||
          !row.roles.every((role: string) => (row.kind === "Product" ? productRoles : serviceRoles).includes(role))) return null;
      const key = JSON.stringify([row.sector, row.subsector, row.kind, row.offering, row.breed, row.coverage]).toLowerCase();
      if (seen.has(key)) return null;
      seen.add(key);
      const {sector, subsector, kind, offering, roles, breed, coverage} = row;
      segments.push({sector, subsector, kind, offering, roles, breed, coverage});
    }
    return segments;
  } catch {
    return null;
  }
}

export function parseRegistrationSectorSelection(raw: string): { sector: string; subsectors: string[] }[] | null {
  if (!raw || raw.length > 6000) return null;
  try {
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > 20) return null;
    const sectors = new Set<string>();
    const result = [];
    for (const row of rows) {
      if (!row || !clean(row.sector, 80) || !row.sector || sectors.has(row.sector.toLowerCase()) ||
          !Array.isArray(row.subsectors) || row.subsectors.length < 1 || row.subsectors.length > 20) return null;
      const subsectors = new Set<string>();
      for (const value of row.subsectors) {
        if (!clean(value, 80) || !value || subsectors.has(value.toLowerCase())) return null;
        subsectors.add(value.toLowerCase());
      }
      sectors.add(row.sector.toLowerCase());
      result.push({sector: row.sector as string, subsectors: row.subsectors as string[]});
    }
    return result;
  } catch {
    return null;
  }
}

export const companyBusinessNatures = [
  "Manufacturer", "Importer", "Exporter", "Distributor", "Wholesaler",
  "Retailer", "Supplier", "Farm / Producer", "Service Provider", "Other",
] as const;

export const companyBusinessCategories = [
  "Feed", "Feed Additives", "Nutrition & Supplements", "Nutraceuticals",
  "Veterinary Medicines", "Vaccines", "Biologicals", "Disinfectants",
  "Equipment", "Diagnostics", "Breeding & Genetics", "Farming & Food Products",
  "Veterinary Treatment", "Other Products or Services",
] as const;

export function parseCompanyBusinessBasics(raw: string) {
  if (!raw || raw.length > 12000) return null;
  try {
    const rows = JSON.parse(raw);
    if (!Array.isArray(rows) || !rows.length || rows.length > 20) return null;
    const seen = new Set<string>();
    const result: { sector: string; categories: string[] }[] = [];
    for (const row of rows) {
      if (!row || !clean(row.sector, 80) || !row.sector || seen.has(row.sector.toLowerCase()) ||
          !Array.isArray(row.categories) || new Set(row.categories).size !== row.categories.length ||
          !row.categories.every((category: string) => (companyBusinessCategories as readonly string[]).includes(category))) return null;
      seen.add(row.sector.toLowerCase());
      result.push({sector: row.sector, categories: row.categories});
    }
    return result;
  } catch {
    return null;
  }
}
