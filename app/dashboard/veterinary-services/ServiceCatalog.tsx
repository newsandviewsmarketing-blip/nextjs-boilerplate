import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { PublicVetPracticeService } from "@/lib/vet-practice-services";
import ServiceFields from "./ServiceFields";
import { saveVetServiceItem } from "./service-actions";
import { parseServiceDraft, serviceDraftTokenPattern } from "./service-draft";

type Service = PublicVetPracticeService & { is_active: boolean };

export default async function ServiceCatalog({ status }: { status?: string } = {}) {
  const identity = await getCurrentIdentity();
  if (!identity?.roles.includes("veterinarian") || identity.profile?.account_status !== "active") return null;

  const db = await createClient();
  const [{ data, error }, {data: accountDraftRow, error: accountDraftError}] = await Promise.all([db.from("vet_practice_service_items")
    .select("id,veterinarian_user_id,service_name,sector,specialty,specialty_other,categories,species,delivery_mode,price_mode,fee_pkr,is_active")
    .eq("veterinarian_user_id", identity.userId)
    .order("created_at", { ascending: false })
    .limit(100),
    db.from("vet_practice_service_drafts").select("revision,draft").eq("veterinarian_user_id",identity.userId).maybeSingle(),
  ]);
  const accountDraft = accountDraftRow ? parseServiceDraft(JSON.stringify(accountDraftRow.draft)) : null;
  const items = (data ?? []) as Service[];
  const newToken = status?.startsWith("created.") ? status.slice(8) : "";
  const clearDraftToken = serviceDraftTokenPattern.test(newToken) ? newToken : undefined;

  return (
    <section id="service-catalog" className="backend-form-card" aria-labelledby="service-catalog-heading">
      <h2 id="service-catalog-heading">My veterinary service catalogue</h2>
      <p>Add a separate listing for each sector or separately priced service. Selecting a category or species does not grant authorization to practise. Your veterinary profile supplies the service area. Listings do not change appointment prices or collect payments.</p>
      {(status === "saved" || clearDraftToken) && <p role="status">Service saved.</p>}
      {status === "invalid" && <p role="alert">Check the service name, sector, categories, species, delivery method and price before saving again.</p>}
      {status === "unavailable" && <p role="alert">The service could not be saved. Please try again later.</p>}
      {error ? <p role="status">The service catalogue is temporarily unavailable.</p> : <>
        {items.length === 0 && <p>No services added yet.</p>}
        {items.length === 100 && <p>Showing your latest 100 service entries.</p>}
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <details>
                <summary>{item.service_name} ({item.is_active ? "Eligible to display" : "Draft / hidden"})</summary>
                <form action={saveVetServiceItem}><ServiceFields item={item} /></form>
              </details>
            </li>
          ))}
        </ul>
        <ServiceFields key={identity.userId} draftAccount={identity.userId} clearDraftToken={clearDraftToken} accountDraft={accountDraft?.token === accountDraftRow?.revision ? accountDraft : null} accountDraftUnavailable={Boolean(accountDraftError)} />
      </>}
    </section>
  );
}
