"use server";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
import {getCurrentIdentity} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {isAvailability} from "@/lib/consultation/status";

async function eligible() {
  const identity = await getCurrentIdentity();
  if (!identity || identity.profile?.account_status !== "active" || !identity.roles.includes("veterinarian")) return null;
  const db = await createClient();
  const [credential, intent] = await Promise.all([
    db.from("veterinarian_profiles").select("user_id,pvmc_number").eq("user_id",identity.userId).eq("verification_status","approved").eq("pvmc_verification_status","approved").maybeSingle(),
    db.rpc("get_my_vet_practice_intent"),
  ]);
  const {data,error} = credential;
  return !error && data?.pvmc_number?.trim() && !intent.error && intent.data === true ? {identity,db} : null;
}
export async function saveConsultation(form:FormData) {
  const ctx = await eligible();
  if (!ctx) redirect("/dashboard");
  const availability = form.get("availability");
  if (!isAvailability(availability)) redirect("/dashboard/consultation?error=Invalid%20availability");
  const fee = String(form.get("fee_pkr") ?? "").trim();
  if (fee && !/^\d{1,8}(?:\.\d{1,2})?$/.test(fee)) redirect("/dashboard/consultation?error=fee");
  const values={fee_pkr:fee || null,enabled:form.get("enabled")==="on",availability,audio:form.get("audio")==="on",video:form.get("video")==="on",appointment:form.get("appointment")==="on"};
  const {data,error}=await ctx.db.from("consultation_preferences").upsert({user_id:ctx.identity.userId,...values},{onConflict:"user_id"}).select("user_id").maybeSingle();
  if (error||!data) redirect("/dashboard/consultation?error=Settings%20could%20not%20be%20saved");
  revalidatePath("/vets"); revalidatePath(`/vets/${ctx.identity.userId}`);
  redirect("/dashboard/consultation?saved=1");
}

export async function saveVeterinarianAppointmentHours(form:FormData) {
  const ctx = await eligible();
  if (!ctx) redirect("/dashboard/consultation?error=profile");
  const rows=[];
  for (let day=0;day<7;day++) {
    const isOpen=form.get(`day_${day}_open`)==="on";
    const appointments=form.get(`day_${day}_appointments`)==="on";
    const opens=String(form.get(`day_${day}_opens`)??"").trim();
    const closes=String(form.get(`day_${day}_closes`)??"").trim();
    const breakStart=String(form.get(`day_${day}_break_start`)??"").trim();
    const breakEnd=String(form.get(`day_${day}_break_end`)??"").trim();
    const slot=Number(form.get(`day_${day}_slot`)??30);
    if (isOpen && (!/^\d{2}:\d{2}$/.test(opens)||!/^\d{2}:\d{2}$/.test(closes)||opens>=closes)) redirect("/dashboard/consultation?error=hours");
    if (isOpen && (breakStart||breakEnd) && (!/^\d{2}:\d{2}$/.test(breakStart)||!/^\d{2}:\d{2}$/.test(breakEnd)||breakStart>=breakEnd||breakStart<opens||breakEnd>closes)) redirect("/dashboard/consultation?error=break");
    if (!Number.isInteger(slot)||slot<5||slot>240) redirect("/dashboard/consultation?error=slot");
    rows.push({veterinarian_user_id:ctx.identity.userId,day_of_week:day,is_open:isOpen,opens_at:isOpen?opens:null,closes_at:isOpen?closes:null,break_start:isOpen&&breakStart?breakStart:null,break_end:isOpen&&breakEnd?breakEnd:null,appointment_enabled:isOpen&&appointments,slot_minutes:slot,updated_at:new Date().toISOString()});
  }
  const {error}=await ctx.db.from("veterinarian_appointment_availability").upsert(rows,{onConflict:"veterinarian_user_id,day_of_week"});
  if(error) redirect(`/dashboard/consultation?error=${encodeURIComponent(error.message.slice(0,120))}`);
  revalidatePath("/dashboard/consultation");
  revalidatePath(`/vets/${ctx.identity.userId}`);
  redirect("/dashboard/consultation?schedule=saved");
}

export async function saveVeterinarianAppointmentException(form:FormData) {
  const ctx=await eligible();
  if(!ctx) redirect("/dashboard/consultation?error=profile");
  const date=String(form.get("exception_date")??"").trim();
  const closed=form.get("is_closed")==="on";
  const opens=String(form.get("opens_at")??"").trim();
  const closes=String(form.get("closes_at")??"").trim();
  const reason=String(form.get("reason")??"").trim();
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||(!closed&&(!/^\d{2}:\d{2}$/.test(opens)||!/^\d{2}:\d{2}$/.test(closes)||opens>=closes))||reason.length>160) redirect("/dashboard/consultation?error=exception");
  const {error}=await ctx.db.from("veterinarian_appointment_exceptions").upsert({veterinarian_user_id:ctx.identity.userId,exception_date:date,is_closed:closed,opens_at:closed?null:opens,closes_at:closed?null:closes,appointment_enabled:!closed,reason:reason||null},{onConflict:"veterinarian_user_id,exception_date"});
  if(error) redirect(`/dashboard/consultation?error=${encodeURIComponent(error.message.slice(0,120))}`);
  revalidatePath("/dashboard/consultation");
  redirect("/dashboard/consultation?exception=saved");
}

export async function deleteVeterinarianAppointmentException(form:FormData) {
  const ctx=await eligible();
  if(!ctx) redirect("/dashboard/consultation?error=profile");
  const id=String(form.get("exception_id")??"").trim();
  if(!/^[0-9a-f-]{36}$/i.test(id)) redirect("/dashboard/consultation?error=exception");
  const {error}=await ctx.db.from("veterinarian_appointment_exceptions").delete().eq("id",id).eq("veterinarian_user_id",ctx.identity.userId);
  if(error) redirect(`/dashboard/consultation?error=${encodeURIComponent(error.message.slice(0,120))}`);
  revalidatePath("/dashboard/consultation");
  redirect("/dashboard/consultation?exception=deleted");
}
export async function consultationHeartbeat():Promise<boolean> {
  const ctx = await eligible();
  if (!ctx) return false;
  const {data,error} = await ctx.db.from("consultation_preferences").update({heartbeat_at:new Date().toISOString()}).eq("user_id",ctx.identity.userId).eq("enabled",true).in("availability",["available","busy"]).select("user_id").maybeSingle();
  return !error && Boolean(data);
}
