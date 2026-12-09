"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isAppointmentDate, isAppointmentTime, isAppointmentId, isBookingMode } from "@/lib/appointment-input";

export async function requestVeterinarianAppointment(formData: FormData) {
  const veterinarianId = String(formData.get("veterinarian_user_id") ?? "").trim();
  const startsOn = String(formData.get("starts_on") ?? "").trim();
  if (!isAppointmentId(veterinarianId)) redirect("/vets");
  const bookingPath = `/vets/${encodeURIComponent(veterinarianId)}`;
  const next = `${bookingPath}${isAppointmentDate(startsOn) ? `?date=${encodeURIComponent(startsOn)}` : ""}#appointment`;
  const identity = await getCurrentIdentity();
  if (!identity) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (identity.profile?.account_status !== "active") redirect("/dashboard?error=Account%20is%20not%20active");

  const idempotencyKey = String(formData.get("idempotency_key") ?? "").trim();
  const startsAt = String(formData.get("starts_at") ?? "").trim();
  const bookingMode = String(formData.get("booking_mode") ?? "");
  const contactName = String(formData.get("contact_name") ?? "").trim();
  const contactEmail = String(formData.get("contact_email") ?? "").trim();
  const contactPhone = String(formData.get("contact_phone") ?? "").trim();
  const animalId = String(formData.get("animal_id") ?? "").trim();
  const species = String(formData.get("animal_species") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!isAppointmentId(idempotencyKey) || !isAppointmentDate(startsOn) || !isAppointmentTime(startsAt) || !isBookingMode(bookingMode) || (animalId && !isAppointmentId(animalId))) {
    redirect(`${bookingPath}?appointment=invalid${isAppointmentDate(startsOn)?`&date=${encodeURIComponent(startsOn)}`:""}#appointment`);
  }
  if (!contactName || (!contactEmail && !contactPhone) || (contactEmail && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail) || contactEmail.length > 254)) || contactPhone.length > 40 || contactName.length > 160 || species.length > 80 || reason.length < 3 || reason.length > 2000) {
    redirect(`${bookingPath}?appointment=invalid${isAppointmentDate(startsOn)?`&date=${encodeURIComponent(startsOn)}`:""}#appointment`);
  }
  const db = await createClient();
  const request = {
    p_veterinarian_user_id: veterinarianId,
    p_idempotency_key: idempotencyKey,
    p_starts_on: startsOn,
    p_starts_at: startsAt,
    p_booking_mode: bookingMode,
    p_contact_name: contactName,
    p_contact_email: contactEmail || null,
    p_contact_phone: contactPhone || null,
    p_reason: reason,
  };
  const { error } = animalId
    ? await db.rpc("request_veterinarian_appointment_for_animal", { ...request, p_animal_id: animalId })
    : await db.rpc("request_veterinarian_appointment", { ...request, p_animal_species: species || null });
  if (error) {
    const detail=error.code==="P0001"?error.message:"We could not process this request. Please retry or contact VetConnect support.";
    redirect(`${bookingPath}?appointment=error&date=${encodeURIComponent(startsOn)}&detail=${encodeURIComponent(detail.slice(0, 180))}#appointment`);
  }
  revalidatePath("/dashboard/appointments");
  redirect(`${bookingPath}?appointment=requested#appointment`);
}
