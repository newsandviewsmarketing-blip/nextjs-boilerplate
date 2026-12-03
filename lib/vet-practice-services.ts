export const VET_SERVICE_SECTORS = {
  pets: "Pets",
  poultry: "Poultry",
  dairy: "Dairy",
  livestock: "Livestock",
  aquaculture: "Aquaculture & fisheries",
  other: "Other",
} as const;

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
  delivery_mode: VetServiceDeliveryMode;
  price_mode: "exact" | "quote";
  fee_pkr: number | null;
};

export function parseVetServiceForm(form: FormData) {
  const serviceName = form.get("service_name");
  const sector = form.get("sector");
  const deliveryMode = form.get("delivery_mode");
  const priceMode = form.get("price_mode");
  const fee = form.get("fee_pkr");
  if (
    typeof serviceName !== "string" ||
    serviceName.trim().length < 3 ||
    serviceName.trim().length > 100 ||
    [...serviceName].some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    }) ||
    typeof sector !== "string" ||
    !Object.hasOwn(VET_SERVICE_SECTORS, sector) ||
    typeof deliveryMode !== "string" ||
    !Object.hasOwn(VET_SERVICE_DELIVERY_MODES, deliveryMode) ||
    (priceMode !== "exact" && priceMode !== "quote")
  ) return null;

  if (priceMode === "exact" &&
      (typeof fee !== "string" || !/^\d{1,8}(?:\.\d{1,2})?$/.test(fee.trim()))
  ) return null;

  return {
    service_name: serviceName.trim(),
    sector: sector as VetServiceSector,
    delivery_mode: deliveryMode as VetServiceDeliveryMode,
    price_mode: priceMode,
    fee_pkr: priceMode === "exact" ? Number(String(fee).trim()) : null,
    is_active: form.get("is_active") === "on",
  };
}
