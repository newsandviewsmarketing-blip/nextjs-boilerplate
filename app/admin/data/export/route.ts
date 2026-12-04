import { NextRequest, NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin";
import { DVM_INSTITUTIONS } from "@/lib/registration-institutions";
import { masterDataCategories } from "@/lib/master-data";
import { csvReferenceCell } from "@/lib/master-data-normalization";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  await requireAdminPermission("master_data.manage", "/admin/data");
  const category = request.nextUrl.searchParams.get("category")?.trim();
  if (category === "institution-reference") {
    const entries = [[ "canonical_id", "institution_name" ], ...DVM_INSTITUTIONS.map((item) => [item.id, item.name])];
    return new NextResponse("\uFEFF" + entries.map((row) => row.map(csvReferenceCell).join(",")).join("\r\n"), { headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="vetconnect-institution-reference.csv"',
      "Cache-Control": "no-store",
    } });
  }
  if (category && !masterDataCategories.some(([value]) => value === category)) {
    return NextResponse.json({ error: "Unknown master-data category." }, { status: 400 });
  }
  const db = await createClient();
  const lines = [["id", "category", "parent_id", "code", "label", "is_active"].map(csvReferenceCell).join(",")];
  for (let offset = 0; offset < 20000; offset += 500) {
    let query = db.from("master_data_items").select("id,category,parent_id,code,label,is_active")
      .order("category").order("label").order("id")
      .range(offset, offset + 499);
    if (category) query = query.eq("category", category);
    const { data, error } = await query;
    if (error) return NextResponse.json({ error: "Could not export options." }, { status: 503 });
    const batch = data ?? [];
    for (const item of batch) lines.push([item.id,item.category,item.parent_id,item.code,item.label,item.is_active].map(csvReferenceCell).join(","));
    if (batch.length < 500) {
      return new NextResponse("\uFEFF" + lines.join("\r\n"), { headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="vetconnect-${category ?? "master-data"}.csv"`,
        "Cache-Control": "no-store",
      } });
    }
  }
  return NextResponse.json({ error: "Export one category to keep the list within the supported limit." }, { status: 422 });
}
