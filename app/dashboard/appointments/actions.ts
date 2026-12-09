"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isAppointmentDate, isAppointmentTime, isAppointmentId } from "@/lib/appointment-input";

export async function manageVeterinarianAppointment(formData: FormData) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/appointments");
  if (identity.profile?.account_status !== "active") redirect("/dashboard");
  const appointmentId = String(formData.get("appointment_id") ?? "").trim();
  const action = String(formData.get("action") ?? "");
  const customerView = formData.get("view") === "customer";
  const returnTo = customerView ? "/dashboard/appointments?view=customer&" : "/dashboard/appointments?";
  const newDate=String(formData.get("starts_on")??"").trim();
  const newTime=String(formData.get("starts_at")??"").trim();
  if ((customerView && action !== "cancel") || !isAppointmentId(appointmentId) || !["confirm", "decline", "cancel", "complete", "reschedule"].includes(action)) {
    redirect(returnTo + "error=request");
  }
  const db = await createClient();
  if(action==="reschedule"&&(!isAppointmentDate(newDate)||!isAppointmentTime(newTime)))redirect("/dashboard/appointments?error=request");
  const rpc = action === "confirm" ? "confirm_veterinarian_appointment" : action === "decline" ? "decline_veterinarian_appointment" : action === "complete" ? "complete_veterinarian_appointment" : action === "reschedule" ? "reschedule_veterinarian_appointment" : "cancel_veterinarian_appointment";
  const args=action==="reschedule"?{p_appointment_id:appointmentId,p_starts_on:newDate,p_starts_at:newTime}:{p_appointment_id:appointmentId};
  const { error } = await db.rpc(rpc,args);
  if (error) {
    const code=error.code==="P0001"?"request":"system";
    redirect(returnTo + "error=" + code);
  }
  revalidatePath("/dashboard/appointments");
  revalidatePath("/dashboard");
  redirect(returnTo + "saved=1");
}
