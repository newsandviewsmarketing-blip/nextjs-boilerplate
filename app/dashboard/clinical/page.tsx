import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { speciesOptions } from '@/lib/clinical-fields';
import { animalLifecyclePreviewEnabled } from '@/lib/animal-lifecycle-preview';
import { animalHistoryPreviewEnabled } from '@/lib/animal-history-preview';
import { clinicalVisitPreviewEnabled } from '@/lib/clinical-visit-preview';
import { registerAnimal, requestAnimalTransfer, respondAnimalTransfer, setAnimalLifecycle } from './actions';

type Animal={id:string;name:string;species:string;breed:string;birth_date?:string|null;birth_date_estimated?:boolean;lifecycle?:string};
type Transfer={id:string;animal_name:string;species:string;mode:string;expires_at:string;direction:string};
const maxPage=400;
const pageSize=25;
const dateTime=new Intl.DateTimeFormat('en-PK',{dateStyle:'medium',timeZone:'Asia/Karachi'});
const input='block w-full rounded border p-2';

export default async function ClinicalPage({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}) {
  if(process.env.VETCONNECT_CLINICAL_PILOT!=='true') return <main className="mx-auto max-w-3xl p-6">
    <h1>Animal health workspace</h1><p>Clinical pilot is not enabled.</p><Link href="/dashboard">Back to dashboard</Link>
  </main>;
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect('/login');
  const params=await searchParams;
  const requested=/^\d{1,3}$/.test(params.page??'')?Number(params.page):1;
  const page=Math.min(maxPage,Math.max(1,requested));
  const start=(page-1)*pageSize;
  const enhanced=animalLifecyclePreviewEnabled();
  const animals=db.from('clinical_animals');
  // Keep each PostgREST projection a literal so Supabase can infer its row shape.
  const projection=enhanced
    ? animals.select('id,name,species,breed,birth_date,birth_date_estimated,lifecycle')
    : animals.select('id,name,species,breed');
  const list=projection.eq('owner_id',user.id)
    .order('created_at',{ascending:false}).order('id').range(start,start+pageSize);
  const [records,transfers]=await Promise.all([list,enhanced?db.rpc('list_my_pending_animal_transfers'):null]);
  const rows=((records.data??[]) as Animal[]).slice(0,pageSize);
  const pending=(transfers?.data??[]) as Transfer[];
  return <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
    <Link href="/dashboard">Back to dashboard</Link><h1 className="text-2xl font-semibold">My animals</h1>
    {enhanced && <p>Preview only. Use synthetic animals and test accounts.</p>}
    {clinicalVisitPreviewEnabled() && <Link href="/dashboard/clinical/visits">Veterinarian test visits</Link>}
    {params.result==='saved' && <p role="status">Animal record updated.</p>}
    {params.result==='error' && <p role="alert">The change could not be saved. Review the details and try again.</p>}
    {records.error ? <p role="alert">Records unavailable. Please contact support.</p> : <>
      <form action={registerAnimal} className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
        <label>Name<input required maxLength={160} name="name" className={input}/></label>
        <label>Species<select required name="species" className={input}>{speciesOptions.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Breed or strain<input name="breed" maxLength={160} className={input}/></label>
        {enhanced && <><label>Date of birth (optional)<input type="date" name="birth_date" min="1900-01-01" className={input}/></label>
          <label><input name="estimated" type="checkbox"/> This date is estimated</label></>}
        <button className="button button-primary" type="submit">Register animal</button>
      </form>
      {!rows.length && <p>No animals on this page.</p>}
      <section aria-label="Your animals" className="grid gap-3 sm:grid-cols-2">
        {rows.map(a=><article key={a.id} className="space-y-2 rounded-xl border p-4">
          <h2 className="font-semibold">{a.name}</h2><p>{a.species} · {a.breed||'Breed not recorded'}</p>
          {a.birth_date && <p>{a.birth_date_estimated?'Estimated birth date':'Birth date'}: {a.birth_date}</p>}
          {enhanced && <p>Status: {a.lifecycle}</p>}
          {animalHistoryPreviewEnabled() && <Link href={`/dashboard/clinical/${a.id}`}>View private history</Link>}
          {enhanced && a.lifecycle!=='deceased' && <details>
            <summary>Manage this animal</summary>
            <form action={setAnimalLifecycle} className="my-2">
              <input type="hidden" name="animal_id" value={a.id}/>
              <button className="button button-secondary" name="status" value={a.lifecycle==='archived'?'active':'archived'} type="submit">
                {a.lifecycle==='archived'?'Restore from archive':'Archive animal'}
              </button>
            </form>
            <form action={setAnimalLifecycle} className="my-2">
              <input type="hidden" name="animal_id" value={a.id}/>
              <label><input name="confirm" type="checkbox" required/> This animal has died; keep its record.</label>
              <button className="button button-secondary" name="status" value="deceased" type="submit">Record death</button>
            </form>
            {a.lifecycle==='active' && <form action={requestAnimalTransfer} className="grid gap-2">
              <input type="hidden" name="animal_id" value={a.id}/>
              <label>Recipient account ID<input name="recipient" required maxLength={36} className={input}/></label>
              <label>Reason<select name="mode" className={input}><option value="transfer">Transfer</option><option value="sale">Sold</option></select></label>
              <p>The recipient must accept. Previous clinical records are not shared automatically.</p>
              <button className="button button-primary" type="submit">Request transfer</button>
            </form>}
          </details>}
        </article>)}
      </section>
      <nav aria-label="Animal pages" className="flex flex-wrap gap-4">
        {page>1 && <Link href={`?page=${page-1}`}>Previous page</Link>}
        {page<maxPage && (records.data?.length??0)>pageSize && <Link href={`?page=${page+1}`}>Next page</Link>}
      </nav>
    </>}
    {enhanced && <section aria-label="Animal transfers" className="space-y-2 rounded-xl border p-4">
      <h2 className="font-semibold">Animal transfers</h2>
      <details><summary>Your receiving account ID</summary><p>Share this only with the person transferring an animal to you. It is not a password.</p><code className="break-all">{user.id}</code></details>
      {transfers?.error && <p role="alert">Transfers could not be loaded.</p>}
      {!transfers?.error && !pending.length && <p>No pending transfers.</p>}
      {pending.map(t=><form key={t.id} action={respondAnimalTransfer} className="space-y-2 border-t p-3">
        <input type="hidden" name="transfer_id" value={t.id}/>
        <p>{t.animal_name} · {t.species} · {t.direction} {t.mode}. Expires {dateTime.format(new Date(t.expires_at))}.</p>
        <div className="flex flex-wrap gap-2">
          {t.direction==='incoming' && <button className="button button-primary" name="decision" value="accept" type="submit">Accept ownership</button>}
          <button className="button button-secondary" name="decision" value="cancel" type="submit">{t.direction==='incoming'?'Decline':'Cancel request'}</button>
        </div>
      </form>)}
    </section>}
  </main>;
}
