import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import {createClient} from "@/lib/supabase/server";
import {clinicalVisitPreviewEnabled} from "@/lib/clinical-visit-preview";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const when=new Intl.DateTimeFormat("en-PK",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Karachi"});
type Visit={id:string;summary:string;vaccination_label:string|null;vaccination_date:string|null;published_at:string};
export const dynamic="force-dynamic";

export default async function ViewTestVisit({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if(!clinicalVisitPreviewEnabled()||!uuid.test(id)) notFound();
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect(`/login?next=${encodeURIComponent(`/dashboard/clinical/visits/${id}`)}`);
  const {data,error}=await db.rpc("get_my_test_visit_record",{p_encounter:id});
  const visit=((data??[]) as Visit[])[0];
  if(error||!visit) notFound();
  return <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-8">
    <Link href="/dashboard/clinical">My animals</Link>
    <h1>Private test visit record</h1>
    <p>Fictional record, not a prescription.</p>
    <time dateTime={visit.published_at}>{when.format(new Date(visit.published_at))} PKT</time>
    <p className="whitespace-pre-wrap break-words">{visit.summary}</p>
    {visit.vaccination_label && <section><h2>Vaccination recorded</h2><p>{visit.vaccination_label} · {visit.vaccination_date}</p></section>}
  </main>;
}
