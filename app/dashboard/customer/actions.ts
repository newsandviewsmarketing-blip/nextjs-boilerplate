"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { speciesOptions } from "@/lib/clinical-fields";
import { validAnimalIdentityText } from "@/lib/animal-identity-input";

async function customerAccount(next: string) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user?.email_confirmed_at) redirect(`/login?next=${encodeURIComponent(next)}`);
  const { data: profile } = await db.from("profiles").select("account_status")
    .eq("id", user.id).maybeSingle();
  if (profile?.account_status !== "active") redirect("/dashboard?section=account");
  return { db, user };
}

const customerPath = "/dashboard/customer";
const animalsPath = "/dashboard/customer/animals";

export async function saveCustomerLocation(form: FormData) {
  const { db, user } = await customerAccount(customerPath);
  const lat = String(form.get("latitude") ?? "").trim();
  const lng = String(form.get("longitude") ?? "").trim();
  const latitude = Number(lat);
  const longitude = Number(lng);
  const valid = /^-?\d{1,3}(\.\d{1,5})?$/.test(lat) && /^-?\d{1,3}(\.\d{1,5})?$/.test(lng)
    && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  if (!valid) redirect(`${customerPath}?location=error`);
  const { error } = await db.from("customer_locations").upsert({ user_id: user.id, latitude, longitude });
  revalidatePath(customerPath);
  redirect(`${customerPath}?location=${error ? "error" : "saved"}`);
}

export async function clearCustomerLocation() {
  const { db, user } = await customerAccount(customerPath);
  const { error } = await db.from("customer_locations").delete().eq("user_id", user.id);
  revalidatePath(customerPath);
  redirect(`${customerPath}?location=${error ? "error" : "removed"}`);
}

export async function addCustomerAnimal(form: FormData) {
  const { db, user } = await customerAccount(animalsPath);
  const name = String(form.get("name") ?? "").trim();
  const species = String(form.get("species") ?? "");
  const breed = String(form.get("breed") ?? "").trim();
  if (!validAnimalIdentityText(name,true) || !validAnimalIdentityText(breed,false) || !speciesOptions.some(option => option === species)) {
    redirect(`${animalsPath}?result=invalid`);
  }
  const { data, error } = await db.from("clinical_animals").insert({ owner_id: user.id, name, species, breed }).select("id").maybeSingle();
  revalidatePath(animalsPath);
  redirect(`${animalsPath}?result=${error || !data ? "error" : "saved"}`);
}

export async function saveCustomerPreferences(form: FormData) {
  const { db }=await customerAccount(customerPath);
  const type=String(form.get("customer_type")??"").trim(), interest=String(form.get("animal_interest")??"").trim();
  if (!type || type.length>180 || interest.length>180 || /[<>\u0000-\u001f]/.test(type+interest)) redirect(`${customerPath}?preferences=error`);
  const {error}=await db.rpc("save_customer_workspace_preferences",{p_customer_type:type,p_animal_interest:interest});
  revalidatePath(customerPath);
  redirect(`${customerPath}?preferences=${error?"error":"saved"}`);
}
