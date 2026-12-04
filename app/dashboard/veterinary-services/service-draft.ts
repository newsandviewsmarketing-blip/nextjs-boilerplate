import {
  VET_SERVICE_DELIVERY_MODES, VET_SERVICE_SECTORS, VET_SERVICE_SPECIALTIES, VET_SERVICE_SPECIES,
  type VetServiceSector,
} from "@/lib/vet-practice-services";

export const serviceDraftTokenPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const serviceDraftKey = (account: string) => "vetconnect:new-service:v1:" + encodeURIComponent(account);
export type ServiceDraft = {
  token: string;
  sector: VetServiceSector;
  categories: string[];
  species: string[];
  other: string;
  name: string;
  delivery: string;
  price: "exact" | "quote";
  fee: string;
};

function boundedText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length <= max &&
    ![...value].some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    });
}
function boundedChoices(value: unknown, allowed: Readonly<Record<string, string>>): value is string[] {
  return Array.isArray(value) && value.length <= 8 && value.length === new Set(value).size &&
    value.every((entry) => typeof entry === "string" && Object.hasOwn(allowed, entry));
}

export function parseServiceDraft(raw: string | null): ServiceDraft | null {
  if (!raw || raw.length > 2200) return null;
  let input: unknown;
  try { input = JSON.parse(raw); } catch { return null; }
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const { token, sector, categories, species, other, name, delivery, price, fee } = input as Record<string, unknown>;
  if (typeof token !== "string" || !serviceDraftTokenPattern.test(token) ||
      typeof sector !== "string" || !Object.hasOwn(VET_SERVICE_SECTORS, sector)) return null;

  const supported = sector as VetServiceSector;
  if (!boundedChoices(categories, VET_SERVICE_SPECIALTIES[supported]) ||
      !boundedChoices(species, VET_SERVICE_SPECIES[supported]) ||
      !boundedText(other, 60) || (!categories.includes("other") && other !== "") ||
      !boundedText(name, 100) || typeof delivery !== "string" ||
      (delivery !== "" && !Object.hasOwn(VET_SERVICE_DELIVERY_MODES, delivery)) ||
      (price !== "exact" && price !== "quote") || typeof fee !== "string" ||
      !/^\d{0,8}(?:\.\d{0,2})?$/.test(fee) || (price === "quote" && fee !== "")) return null;

  // Only return allowlisted catalogue fields. Never load stored publication or identity fields.
  return { token, sector: supported, categories, species, other, name, delivery, price, fee };
}
