"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { clinicalVisitPreviewEnabled } from "@/lib/clinical-visit-preview";

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const path="/dashboard/clinical/visits";
export async function publishTestVisit(form:FormData) {
  if(!clinicalVisitPreviewEnabled()) redirect("/dashboard");
  const get=(field:string)=>String(form.get(field)??"").trim();
  const appointment=get("appointment_id"), summary=get("summary"), vaccine=get("recorded_vaccine"), date=get("vaccination_date");
  if(!uuid.test(appointment)||!summary||summary.length>2000||vaccine.length>120||
    (!!vaccine!==!!date)||(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))||form.get("confirm")!=="on") {
    redirect(`${path}?result=error`);
  }
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect("/login");
  const {data,error}=await db.rpc("publish_my_test_visit",{
    p_appointment:appointment,p_summary:summary,p_vaccine_label:vaccine||null,p_vaccine_date:date||null,
  });
  if(error||typeof data!=="string"||!uuid.test(data)) redirect(`${path}?result=error`);
  redirect(`${path}/${data}`);
}
