"use server";
import {createClient} from "@/lib/supabase/server";
import {isSyntheticCheckoutPreview} from "@/lib/synthetic-checkout-preview";
import {animalHistoryPreviewEnabled} from "@/lib/animal-history-preview";
import {redirect} from "next/navigation";
import {revalidatePath} from "next/cache";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function linkRegisteredTestAnimal(form:FormData) {
  if(!isSyntheticCheckoutPreview()||!animalHistoryPreviewEnabled()) redirect("/dashboard");
  const booking=String(form.get("booking_id")??""),animal=String(form.get("animal_id")??"");
  if(!uuid.test(booking)) redirect("/dashboard/appointments");
  const next=`/dashboard/consultation/test-checkout/${booking}`;
  if(!uuid.test(animal)) redirect(`${next}?link=error`);
  const db=await createClient();
  const {data:{user}}=await db.auth.getUser();
  if(!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  const {error}=await db.rpc("link_my_test_checkout_animal",{p_appointment:booking,p_animal:animal});
  if(error) redirect(`${next}?link=error`);
  revalidatePath(`/dashboard/clinical/${animal}`);
  redirect(next);
}
