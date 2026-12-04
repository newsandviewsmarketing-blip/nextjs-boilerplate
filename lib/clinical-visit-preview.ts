import { animalHistoryPreviewEnabled } from "@/lib/animal-history-preview";
import { isSyntheticCheckoutPreview } from "@/lib/synthetic-checkout-preview";

export function clinicalVisitPreviewEnabled() {
  return animalHistoryPreviewEnabled() && isSyntheticCheckoutPreview() &&
    process.env.VETCONNECT_CLINICAL_VISITS==="1";
}
