"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdminPermission } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";

export async function reviewServiceScope(form: FormData) {
  const path="/admin/service-scope";
  await requireAdminPermission("regulatory.review",path);
  const offer=String(form.get("offer")??"").trim(), species=String(form.get("species")??"").trim();
  const decision=String(form.get("decision")??""), reason=String(form.get("reason")??"").trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(offer)||
     !/^[a-z_]{1,80}$/.test(species)||!["approved","revoked"].includes(decision)||reason.length<25||reason.length>1000) redirect(path+"?result=error");
  const db=await createClient();
  const {error}=await db.rpc("review_vet_practice_service_scope", {
    p_offer_id:offer,p_species:species,p_decision:decision,p_reason:reason,
  });
  if(error) redirect(path+"?result=error");
  revalidatePath(path);
  revalidatePath("/vets/[id]/service-appointment","page");
  redirect(path+"?result=saved");
}
