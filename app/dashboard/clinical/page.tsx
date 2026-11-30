import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { speciesOptions } from '@/lib/clinical-fields';
import { registerAnimal } from './actions';
export default async function ClinicalPage(){
 if(process.env.VETCONNECT_CLINICAL_PILOT!=='true') return <main className="mx-auto max-w-3xl p-6"><h1>Animal health workspace</h1><p>Clinical pilot is not enabled.</p><Link href="/dashboard">Back to dashboard</Link></main>;
 const db=await createClient(); const {data:{user}}=await db.auth.getUser(); if(!user) redirect('/login');
 const {data,error}=await db.from('clinical_animals').select('id,name,species,breed').eq('owner_id',user.id).order('created_at',{ascending:false}).limit(100);
 return <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8"><Link href="/dashboard">Back to dashboard</Link><h1 className="text-2xl font-semibold">My animals</h1><p>Private animal registration pilot</p>{error?<p role="alert">Records unavailable. Please contact support.</p>:<><form action={registerAnimal} className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2"><label>Name<input required maxLength={160} name="name" className="block w-full rounded border p-2"/></label><label>Species<select required name="species" className="block w-full rounded border p-2">{speciesOptions.map(s=><option key={s}>{s}</option>)}</select></label><label>Breed or strain<input name="breed" maxLength={160} className="block w-full rounded border p-2"/></label><button className="rounded bg-teal-800 p-2 text-white" type="submit">Register animal</button></form><section className="grid gap-3 sm:grid-cols-2">{(data??[]).map(a=><article key={a.id} className="rounded-xl border p-4"><h2 className="font-semibold">{a.name}</h2><p>{a.species} · {a.breed||'Breed not recorded'}</p></article>)}</section></>}</main>;
}
