'use server';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { speciesOptions } from '@/lib/clinical-fields';
import { animalLifecyclePreviewEnabled } from '@/lib/animal-lifecycle-preview';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const route='/dashboard/clinical';
function value(form: FormData, key: string) { return String(form.get(key)??'').trim(); }
async function signedInDb() {
  if(process.env.VETCONNECT_CLINICAL_PILOT!=='true') redirect('/dashboard');
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect('/login');
  return {db,user};
}
function finish(ok: boolean) {
  revalidatePath(route);
  redirect(`${route}?result=${ok?'saved':'error'}`);
}
export async function registerAnimal(form:FormData) {
  const {db,user}=await signedInDb();
  const name=value(form,'name'), species=value(form,'species'), breed=value(form,'breed');
  if(!name||name.length>160||breed.length>160||!speciesOptions.some(s=>s===species)) finish(false);
  const age=value(form,'birth_date');
  if(animalLifecyclePreviewEnabled()&&age&&!/^\d{4}-\d{2}-\d{2}$/.test(age)) finish(false);
  const fields=animalLifecyclePreviewEnabled()
    ? {birth_date:age||null,birth_date_estimated:!!age&&form.get('estimated')==='on'} : {};
  const {error}=await db.from('clinical_animals').insert({owner_id:user.id,name,species,breed,...fields});
  finish(!error);
}
export async function setAnimalLifecycle(form:FormData) {
  if(!animalLifecyclePreviewEnabled()) redirect('/dashboard');
  const {db}=await signedInDb();
  const id=value(form,'animal_id'), state=value(form,'status');
  if(!uuid.test(id)||!['active','archived','deceased'].includes(state)) finish(false);
  if(state==='deceased'&&form.get('confirm')!=='on') finish(false);
  const {error}=await db.rpc('set_my_animal_lifecycle',{p_id:id,p_lifecycle:state});
  finish(!error);
}
export async function requestAnimalTransfer(form:FormData) {
  if(!animalLifecyclePreviewEnabled()) redirect('/dashboard');
  const {db}=await signedInDb();
  const id=value(form,'animal_id'), recipient=value(form,'recipient'), mode=value(form,'mode');
  if(!uuid.test(id)||!uuid.test(recipient)||!['sale','transfer'].includes(mode)) finish(false);
  const {error}=await db.rpc('request_my_animal_transfer',{p_id:id,p_recipient:recipient,p_mode:mode});
  finish(!error);
}
export async function respondAnimalTransfer(form:FormData) {
  if(!animalLifecyclePreviewEnabled()) redirect('/dashboard');
  const {db}=await signedInDb();
  const id=value(form,'transfer_id'), decision=value(form,'decision');
  if(!uuid.test(id)||!['accept','cancel'].includes(decision)) finish(false);
  const {error}=await db.rpc('respond_to_my_animal_transfer',{p_transfer:id,p_accept:decision==='accept'});
  finish(!error);
}
