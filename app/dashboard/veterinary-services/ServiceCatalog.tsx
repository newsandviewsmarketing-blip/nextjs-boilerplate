import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  VET_SERVICE_DELIVERY_MODES,
  VET_SERVICE_SECTORS,
  type PublicVetPracticeService,
} from "@/lib/vet-practice-services";
import { saveVetServiceItem } from "./service-actions";

type Service = PublicVetPracticeService & { is_active: boolean };

function ServiceFields({ item }: { item?: Service }) {
  return (
    <fieldset>
      <legend>{item ? "Edit service" : "New service"}</legend>
      {item && <input type="hidden" name="id" value={item.id} />}
      <label>Service name
        <input name="service_name" required minLength={3} maxLength={100} defaultValue={item?.service_name} />
      </label>
      <label>Animal sector
        <select name="sector" required defaultValue={item?.sector ?? ""}>
          <option value="" disabled>Choose a sector</option>
          {Object.entries(VET_SERVICE_SECTORS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>How you deliver it
        <select name="delivery_mode" required defaultValue={item?.delivery_mode ?? ""}>
          <option value="" disabled>Choose a delivery method</option>
          {Object.entries(VET_SERVICE_DELIVERY_MODES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Price type
        <select name="price_mode" defaultValue={item?.price_mode ?? "quote"}>
          <option value="quote">Ask for a quote</option>
          <option value="exact">List an exact PKR price</option>
        </select>
      </label>
      <label>Listed price (PKR; fill only for exact price)
        <input name="fee_pkr" type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01"
          defaultValue={item?.fee_pkr ?? ""} />
      </label>
      <label className="checkbox-line">
        <input type="checkbox" name="is_active" defaultChecked={item?.is_active ?? false} />
        Show this service when my public veterinary listing is eligible
      </label>
      <button className="button button-secondary" type="submit">{item ? "Save changes" : "Add service"}</button>
    </fieldset>
  );
}

export default async function ServiceCatalog({ status }: { status?: string } = {}) {
  const identity = await getCurrentIdentity();
  if (!identity?.roles.includes("veterinarian") || identity.profile?.account_status !== "active") return null;

  const db = await createClient();
  const { data, error } = await db.from("vet_practice_service_items")
    .select("id,veterinarian_user_id,service_name,sector,delivery_mode,price_mode,fee_pkr,is_active")
    .eq("veterinarian_user_id", identity.userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const items = (data ?? []) as Service[];

  return (
    <section id="service-catalog" className="backend-form-card" aria-labelledby="service-catalog-heading">
      <h2 id="service-catalog-heading">My veterinary service catalogue</h2>
      <p>List services you are authorized to provide. Your veterinary profile supplies the service area. Listings do not change appointment prices or collect payments.</p>
      {status === "saved" && <p role="status">Service saved.</p>}
      {status === "invalid" && <p role="alert">Check the service name, sector, delivery method and price before saving again.</p>}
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
        <form action={saveVetServiceItem}><ServiceFields /></form>
      </>}
    </section>
  );
}
