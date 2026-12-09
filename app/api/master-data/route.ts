import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { referenceMatches } from "@/lib/master-data-normalization";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) return NextResponse.json({ items: [] });
  const url = new URL(request.url);
  const category = url.searchParams.get("category")?.trim();
  const parentId = url.searchParams.get("parent_id")?.trim();
  const search = url.searchParams.get("q")?.trim();
  if (search && (!category || search.length > 100)) return NextResponse.json({ items: [], error: "Choose a category before searching." }, { status: 400 });
  const supabase = await createClient();
  let query = supabase
    .from("master_data_items")
    .select("id, category, parent_id, code, label, metadata, sort_order")
    .eq("is_active", true)
    .order("sort_order")
    .order("label");
  if (category) query = query.eq("category", category);
  if (parentId) query = query.eq("parent_id", parentId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ items: [], error: error.message }, { status: 500 });
  return NextResponse.json({ items: search ? (data ?? []).filter((item) => referenceMatches(item, search)).slice(0, 50) : data ?? [] });
}
