'use server';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { speciesOptions } from '@/lib/clinical-fields';
export async function registerAnimal(form:FormData) {
 if(process.env.VETCONNECT_CLINICAL_PILOT!=='true') throw new Error('Clinical pilot disabled');
 const db=await createClient();
 const {data:{user}}=await db.auth.getUser();
 if(!user) throw new Error('Sign in required');
 const name=String(form.get('name')??'').trim(), species=String(form.get('species')??''), breed=String(form.get('breed')??'').trim();
 if(!name||name.length>160||breed.length>160||!speciesOptions.some(s=>s===species)) throw new Error('Invalid animal details');
 const {error}=await db.from('clinical_animals').insert({owner_id:user.id,name,species,breed});
 if(error) throw new Error('Animal could not be saved. Contact support.');
 revalidatePath('/dashboard/clinical');
}
