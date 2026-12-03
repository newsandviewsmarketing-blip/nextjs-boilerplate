"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const route = "/dashboard/veterinary-services";

export async function savePracticeIntent(form: FormData) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=/dashboard/veterinary-services");
  if (!identity.roles.includes("veterinarian") || identity.profile?.account_status !== "active") redirect("/dashboard");
  const values = form.getAll("offers_services");
  const choice = values[0];
  if (values.length !== 1 || (choice !== "yes" && choice !== "no")) redirect(`${route}?result=error`);
  const db = await createClient();
  const { data, error } = await db.rpc("set_my_vet_practice_intent", { p_offers_services: choice === "yes" });
  if (error || data !== (choice === "yes")) redirect(`${route}?result=error`);
  for (const path of [route, "/dashboard", "/dashboard/consultation", "/", "/vets", `/vets/${identity.userId}`, "/sitemap.xml"]) {
    revalidatePath(path);
  }
  redirect(`${route}?result=saved&step=${choice === "yes" ? "services" : "choice"}`);
}
