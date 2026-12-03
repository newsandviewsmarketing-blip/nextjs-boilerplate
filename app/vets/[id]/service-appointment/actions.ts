"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentIdentity } from "@/lib/auth";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function requestReviewedService(form: FormData) {
  const get=(key:string)=>String(form.get(key)??"").trim();
  const veterinarian=get("veterinarian"), offer=get("offer"), key=get("key"), revision=get("revision");
  const animal=get("animal"), date=get("date"), time=get("time");
  if(![veterinarian,offer,key].every(value=>uuid.test(value))) redirect("/vets");
  const path=`/vets/${veterinarian}/service-appointment`;
  const params=new URLSearchParams({offer});
  if(/^[a-z_]{1,80}$/.test(animal)) params.set("animal",animal);
  if(/^\d{4}-\d{2}-\d{2}$/.test(date)) params.set("date",date);
  const next=`${path}?${params.toString()}`;
  const identity=await getCurrentIdentity();
  if(!identity) redirect(`/login?next=${encodeURIComponent(next)}`);
  if(identity.profile?.account_status!=="active") redirect("/dashboard");
  if(!params.has("date")||!params.has("animal")||!/^\d{2}:\d{2}$/.test(time)||!/^[a-f0-9]{64}$/.test(revision)) redirect(`${next}&result=error`);
  const db=await createClient();
  const {error}=await db.rpc("request_reviewed_vet_service_appointment",{
    p_veterinarian_user_id:veterinarian,p_idempotency_key:key,p_starts_on:date,p_starts_at:time,
    p_offer_id:offer,p_expected_revision:revision,p_contact_name:get("name"),
    p_contact_email:get("email")||null,p_contact_phone:get("phone")||null,p_animal_species:animal,p_reason:get("reason"),
  });
  if(error) redirect(`${next}&result=error`);
  revalidatePath("/dashboard/appointments");
  redirect(`${next}&result=sent`);
}
