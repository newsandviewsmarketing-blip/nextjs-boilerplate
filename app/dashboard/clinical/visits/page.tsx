import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {clinicalVisitPreviewEnabled} from "@/lib/clinical-visit-preview";
import {publishTestVisit} from "./actions";
type Work={appointment_id:string;animal_name:string;species:string;starts_at:string;published_id:string|null};
const when=new Intl.DateTimeFormat("en-PK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Karachi"});
export const dynamic="force-dynamic";

export default async function ClinicalTestVisits({searchParams}:{searchParams:Promise<{result?:string}>}) {
  if(!clinicalVisitPreviewEnabled()) notFound();
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect("/login");
  const [{result},{data,error}]=await Promise.all([searchParams,db.rpc("list_my_test_visit_work")]);
  const items=(data??[]) as Work[];
  return <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-8">
    <Link href="/dashboard/appointments">My appointments</Link>
    <h1>Veterinarian test visits</h1>
    <p>Use fictional animal and visit information only. This does not issue a prescription or recommend a vaccine.</p>
    {result==="error" && <p role="alert">The record was not published. Review the details and visit eligibility.</p>}
    {error ? <p role="alert">Eligible test visits could not be loaded.</p> : !items.length ? <p>No eligible test visits.</p> :
      items.map(item=><article key={item.appointment_id} className="space-y-2 rounded-xl border p-4">
        <h2>{item.animal_name} · {item.species}</h2>
        <p>{when.format(new Date(item.starts_at))} PKT</p>
        {item.published_id?<Link href={`/dashboard/clinical/visits/${item.published_id}`}>View published test record</Link>:
          <details><summary>Write test visit record</summary>
            <form action={publishTestVisit} className="mt-3 grid gap-3">
              <input type="hidden" name="appointment_id" value={item.appointment_id}/>
              <label>Visit summary<textarea name="summary" required rows={4} maxLength={2000} className="block w-full rounded border p-2"/></label>
              <p>If relevant, record an already completed synthetic vaccination; both fields are required for this entry.</p>
              <label>Recorded vaccination label<input name="recorded_vaccine" maxLength={120} className="block w-full rounded border p-2"/></label>
              <label>Date already given<input name="vaccination_date" type="date" className="block w-full rounded border p-2"/></label>
              <label><input type="checkbox" name="confirm" required/> Publish this fictional record to the appointment owner. It cannot be overwritten.</label>
              <button type="submit" className="button button-primary">Publish test record</button>
            </form>
          </details>}
      </article>)}
  </main>;
}
