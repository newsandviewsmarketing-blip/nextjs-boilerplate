import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {createClient} from '@/lib/supabase/server';
import {animalHistoryPreviewEnabled} from '@/lib/animal-history-preview';
import {clinicalVisitPreviewEnabled} from '@/lib/clinical-visit-preview';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const time=new Intl.DateTimeFormat('en-PK',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Karachi'});
type Event={event_id:string;event_type:string;event_time:string;event_status:string};
export const dynamic='force-dynamic';

export default async function AnimalHistory({params,searchParams}:{
  params:Promise<{id:string}>;searchParams:Promise<{page?:string}>;
}) {
  const [{id},query]=await Promise.all([params,searchParams]);
  if(!animalHistoryPreviewEnabled()||!uuid.test(id)) notFound();
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect('/login');
  const {data:animal,error:animalError}=await db.from('clinical_animals')
    .select('id,name,species').eq('id',id).eq('owner_id',user.id).maybeSingle();
  if(animalError||!animal) notFound();
  const page=Math.min(400,Math.max(1,/^\d{1,3}$/.test(query.page??'')?Number(query.page):1));
  const {data,error}=await db.rpc('list_my_animal_history_preview',{p_animal:id,p_offset:(page-1)*25});
  const events=(data??[]) as Event[];
  return <main className="mx-auto max-w-3xl space-y-4 p-4 sm:p-8">
    <Link href="/dashboard/clinical">My animals</Link>
    <h1 className="text-2xl font-semibold">{animal.name} · {animal.species}</h1>
    <p>Private history preview. Only appointment status and clinical record dates are shown here.</p>
    {error?<p role="alert">History could not be loaded.</p>:<>
      {!events.length&&<p>No history for this animal on this page.</p>}
      <ol className="space-y-2">{events.slice(0,25).map(e=><li key={`${e.event_type}:${e.event_id}`} className="rounded border p-3">
        <p>{e.event_type==='appointment'?'Test appointment':'Clinical record'} · {e.event_status}</p>
        <time dateTime={e.event_time}>{time.format(new Date(e.event_time))} PKT</time>
        {e.event_type==='published_test_visit' && clinicalVisitPreviewEnabled() && <p><Link href={`/dashboard/clinical/visits/${e.event_id}`}>View private test record</Link></p>}
      </li>)}</ol>
      <nav aria-label="History pages" className="flex flex-wrap gap-4">
        {page>1&&<Link href={`?page=${page-1}`}>Previous page</Link>}
        {page<400&&events.length>25&&<Link href={`?page=${page+1}`}>Next page</Link>}
      </nav>
    </>}
  </main>;
}
