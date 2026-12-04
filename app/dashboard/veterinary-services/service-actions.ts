"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentIdentity } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseVetServiceForm } from "@/lib/vet-practice-services";
import { parseServiceDraft, serviceDraftTokenPattern } from "./service-draft";

const workspace = "/dashboard/veterinary-services";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function result(status: string): never {
  redirect(`${workspace}?service_status=${status}#service-catalog`);
}

export async function saveVetServiceItem(form: FormData) {
  const identity = await getCurrentIdentity();
  if (!identity) redirect("/login?next=%2Fdashboard%2Fveterinary-services");
  if (!identity.roles.includes("veterinarian") || identity.profile?.account_status !== "active") {
    redirect("/dashboard");
  }

  const service = parseVetServiceForm(form);
  const id = form.get("id");
  if (!service || (id !== null && (typeof id !== "string" || !uuid.test(id)))) result("invalid");

  const db = await createClient();
  const save = id === null
    ? db.from("vet_practice_service_items").insert({ veterinarian_user_id: identity.userId, ...service })
    : db.from("vet_practice_service_items").update(service).eq("id", id).eq("veterinarian_user_id", identity.userId);
  const { data, error } = await save.select("id").maybeSingle();
  if (error || !data) result("unavailable");

  revalidatePath(workspace);
  revalidatePath(`/vets/${identity.userId}`);
  const draftToken = form.get("service_draft_token");
  if (id === null && typeof draftToken === "string" && serviceDraftTokenPattern.test(draftToken)) {
    // Deleting is best effort and revision-scoped; a different device’s draft must not be removed.
    await db.from("vet_practice_service_drafts").delete().eq("veterinarian_user_id", identity.userId).eq("revision", draftToken);
    result("created." + draftToken);
  }
  result("saved");
}

export async function syncNewVetServiceDraft(raw: string, expected: string | null): Promise<"saved" | "conflict" | "unavailable"> {
  const identity = await getCurrentIdentity();
  if (!identity?.roles.includes("veterinarian") || identity.profile?.account_status !== "active") {
    return "unavailable";
  }
  if (typeof raw !== "string" || (expected !== null &&
      (typeof expected !== "string" || !serviceDraftTokenPattern.test(expected)))) return "unavailable";
  const draft = parseServiceDraft(raw);
  if (!draft) return "unavailable";

  const db = await createClient();
  const values = { revision: draft.token, draft };
  const request = expected === null
    ? db.from("vet_practice_service_drafts").insert({ veterinarian_user_id: identity.userId, ...values })
    : db.from("vet_practice_service_drafts").update({ ...values, updated_at: new Date().toISOString() })
        .eq("veterinarian_user_id", identity.userId).eq("revision", expected);
  const { data, error } = await request.select("revision").maybeSingle();
  if (error?.code === "23505") return "conflict";
  if (error) return "unavailable";
  return data?.revision === draft.token ? "saved" : "conflict";
}
