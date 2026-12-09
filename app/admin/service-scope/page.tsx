import Link from "next/link";
import { requireAdminPermission } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { reviewServiceScope } from "./actions";

export const dynamic="force-dynamic";
type QueueItem={offer_id:string;provider_name:string;service_name:string;species:string;review_state:string};
export default async function VeterinaryServiceScopeReview({searchParams}:{searchParams:Promise<{result?:string}>}) {
  await requireAdminPermission("regulatory.review","/admin/service-scope");
  const q=await searchParams;
  const db=await createClient();
  const {data,error}=await db.rpc("list_vet_practice_service_scope_queue");
  const items=(data??[]) as QueueItem[];
  return <main className="section"><div className="shell">
    <Link href="/admin/reviews">Back to verification centre</Link>
    <h1>Review online veterinary service scope</h1>
    <p>Review each service and animal against the veterinarian’s evidence. This does not grant a PVMC credential, video access, or clinic permissions. Changes to the service require a new review.</p>
    {q.result==="saved" && <p role="status">Review saved.</p>}
    {q.result==="error" && <p role="alert">Review was not saved. Check eligibility and the evidence note.</p>}
    {error ? <p role="alert">The service review queue is unavailable.</p> : items.length===0 ? <p>No eligible service scope records to review.</p> :
      <ul className="workspace-record-list">{items.map(item=><li key={item.offer_id+":"+item.species}><article className="backend-form-card">
        <h2>{item.service_name}</h2><p>{item.provider_name} · {item.species.replaceAll("_"," ")} · {item.review_state}</p>
        <form action={reviewServiceScope} className="backend-form">
          <input type="hidden" name="offer" value={item.offer_id} />
          <input type="hidden" name="species" value={item.species} />
          <label>Evidence reference and reason <textarea name="reason" minLength={25} maxLength={1000} required /></label>
          <p>Do not paste personal documents or private credential numbers.</p>
          <button className="button button-primary" type="submit" name="decision" value="approved">Approve this scope</button>
          {item.review_state!=="pending" && <button className="button button-secondary" type="submit" name="decision" value="revoked">Revoke</button>}
        </form>
      </article></li>)}</ul>}
  </div></main>;
}
