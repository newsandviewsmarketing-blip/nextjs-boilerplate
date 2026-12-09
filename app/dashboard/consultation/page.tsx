import Link from "next/link";
import {redirect} from "next/navigation";
import {getCurrentIdentity} from "@/lib/auth";
import {createClient} from "@/lib/supabase/server";
import {saveConsultation,saveVeterinarianAppointmentHours,saveVeterinarianAppointmentException,deleteVeterinarianAppointmentException} from "./actions";
import Presence from "./Presence";
export const dynamic="force-dynamic";
const weekdays=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
type WeeklyHours={day_of_week:number;is_open:boolean;opens_at:string|null;closes_at:string|null;break_start:string|null;break_end:string|null;appointment_enabled:boolean;slot_minutes:number};
type AppointmentException={id:string;exception_date:string;is_closed:boolean;opens_at:string|null;closes_at:string|null;reason:string|null};
export default async function ConsultationPage({searchParams}:{searchParams:Promise<{saved?:string;schedule?:string;exception?:string;error?:string}>}) {
  const identity=await getCurrentIdentity(); if(!identity)redirect("/login?next=/dashboard/consultation");
  if(identity.profile?.account_status!=="active" || !identity.roles.includes("veterinarian"))redirect("/dashboard");
  const db=await createClient();
  const intent=await db.rpc("get_my_vet_practice_intent");
  if(intent.error || intent.data!==true) redirect("/dashboard/veterinary-services");
  const {data:credential,error:vetError}=await db.from("veterinarian_profiles").select("user_id,pvmc_number").eq("user_id",identity.userId).eq("verification_status","approved").eq("pvmc_verification_status","approved").maybeSingle();
  const vet = credential?.pvmc_number?.trim() ? credential : null;
  const params=await searchParams;
  const {data:p,error}=vet&&!vetError?await db.from("consultation_preferences").select("enabled,availability,audio,video,appointment,fee_pkr").eq("user_id",identity.userId).maybeSingle():{data:null,error:null};
  const [{data:hours},{data:exceptions}]=vet&&!vetError?await Promise.all([
    db.from("veterinarian_appointment_availability").select("day_of_week,is_open,opens_at,closes_at,break_start,break_end,appointment_enabled,slot_minutes").eq("veterinarian_user_id",identity.userId),
    db.from("veterinarian_appointment_exceptions").select("id,exception_date,is_closed,opens_at,closes_at,reason").eq("veterinarian_user_id",identity.userId).order("exception_date",{ascending:true}),
  ]):[{data:null},{data:null}];
  const weekly=new Map<number,WeeklyHours>(((hours??[]) as WeeklyHours[]).map(row=>[row.day_of_week,row]));
  const dateExceptions=(exceptions??[]) as AppointmentException[];
  return <main className="section"><div className="shell"><Link href="/dashboard">Back to workspace</Link><h1>Consultation and appointment settings</h1>
  {(!vet||vetError)?<p>Consultation settings require an active, approved and PVMC-verified veterinarian profile.</p>:error?<p>Consultation settings are unavailable. Contact administration.</p>:<section className="backend-form-card">
  {params.saved==="1"&&<p role="status">Settings saved.</p>}{params.schedule==="saved"&&<p role="status">Weekly appointment hours saved.</p>}{params.exception&&<p role="status">Date exception updated.</p>}{params.error&&<p role="alert">Could not save: {params.error}</p>}
  <form action={saveConsultation} className="backend-form"><label><input type="checkbox" name="enabled" defaultChecked={p?.enabled??false}/> Enable consultation profile</label>
  <label>Availability<select name="availability" defaultValue={p?.availability??"offline"}><option value="available">Available</option><option value="busy">Busy</option><option value="offline">Offline</option><option value="appointment">By appointment only</option></select></label>
  <label><input type="checkbox" name="audio" defaultChecked={p?.audio??false}/> Audio preference</label><label><input type="checkbox" name="video" defaultChecked={p?.video??false}/> Video preference</label><label><input type="checkbox" name="appointment" defaultChecked={p?.appointment??false}/> Accept direct appointment requests</label><label>Consultation fee (PKR)<input name="fee_pkr" type="number" min="0" max="99999999.99" step="0.01" defaultValue={p?.fee_pkr??""}/></label><button className="button button-primary" type="submit">Save preferences</button></form>
  <Presence active={Boolean(p?.enabled&&["available","busy"].includes(p.availability))}/><p>Audio and video calls are not enabled. Platform publication requires administrator activation.</p>
  <h2>Weekly appointment hours</h2><p>Choose the days and times when patients may request an appointment. Times use Pakistan Standard Time.</p>
  <form action={saveVeterinarianAppointmentHours} className="backend-form-card"><div className="workspace-record-list">{weekdays.map((name,day)=>{const h=weekly.get(day);return <fieldset className="backend-form" key={day}><legend>{name}</legend>
    <label><input type="checkbox" name={`day_${day}_open`} defaultChecked={h?.is_open??false}/> Open</label><label>Opens<input type="time" name={`day_${day}_opens`} defaultValue={h?.opens_at?.slice(0,5)??"09:00"}/></label><label>Closes<input type="time" name={`day_${day}_closes`} defaultValue={h?.closes_at?.slice(0,5)??"17:00"}/></label>
    <label>Break starts<input type="time" name={`day_${day}_break_start`} defaultValue={h?.break_start?.slice(0,5)??""}/></label><label>Break ends<input type="time" name={`day_${day}_break_end`} defaultValue={h?.break_end?.slice(0,5)??""}/></label>
    <label>Slot length<select name={`day_${day}_slot`} defaultValue={h?.slot_minutes??30}>{[15,20,30,45,60,90,120].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label><label><input type="checkbox" name={`day_${day}_appointments`} defaultChecked={h?.appointment_enabled??false}/> Accept requests</label>
  </fieldset>})}</div><button className="button button-primary" type="submit">Save weekly hours</button></form>
  <h3>One-day schedule changes</h3><form action={saveVeterinarianAppointmentException} className="backend-form-card backend-form"><label>Date<input type="date" name="exception_date" required/></label><label><input type="checkbox" name="is_closed"/> Close appointments for this date</label><label>Special opening time<input type="time" name="opens_at"/></label><label>Special closing time<input type="time" name="closes_at"/></label><label>Reason<input name="reason" maxLength={160}/></label><button className="button button-secondary" type="submit">Save date change</button></form>
  {dateExceptions.length?<ul className="workspace-record-list">{dateExceptions.map(x=><li key={x.id}><strong>{x.exception_date}</strong> · {x.is_closed?"Closed":`${x.opens_at?.slice(0,5)}–${x.closes_at?.slice(0,5)}`} {x.reason&&`· ${x.reason}`} <form action={deleteVeterinarianAppointmentException} style={{display:"inline"}}><input type="hidden" name="exception_id" value={x.id}/><button type="submit">Remove</button></form></li>)}</ul>:<p>No one-day changes set.</p>}
  <div className="card-actions"><Link href="/dashboard/appointments">Appointment inbox</Link><Link href="/dashboard/clinics">Clinic schedules and appointments</Link></div></section>}</div></main>;
}
