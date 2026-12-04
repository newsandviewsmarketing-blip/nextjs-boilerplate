import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { test } from "node:test";

const file = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const codeUrl = (code) => "data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(code)).toString("base64");
const prefix = "app/dashboard/veterinary-services/";
const lib = codeUrl(file("lib/vet-practice-services.ts"));
const drafts = await import(codeUrl(file(prefix + "service-draft.ts").replace('"@/lib/vet-practice-services"', JSON.stringify(lib))));
const revision = "00000000-0000-0000-0000-000000000012";
const base = {token:revision,sector:"pets",categories:["medicine"],species:["cats"],other:"",name:"Consultation",delivery:"clinic",price:"quote",fee:""};

test("cross-device draft validator permits partial drafts, strips status and never restores unknown fields", () => {
  assert.deepEqual(drafts.parseServiceDraft(JSON.stringify({...base,active:true,is_active:true,email:"owner@example.com",baseRevision:revision})), base);
  assert.ok(drafts.parseServiceDraft(JSON.stringify({...base,categories:[],species:[],name:"",delivery:""})));
  for (const invalid of [{species:["goats"]},{name:"a".repeat(101)},{fee:"20"},{token:"bad"},{categories:["medicine","medicine"]}]) {
    assert.equal(drafts.parseServiceDraft(JSON.stringify({...base,...invalid})), null);
  }
  assert.notEqual(drafts.serviceDraftKey("first"), drafts.serviceDraftKey("second"));
});

test("cross-device writes, clears and browser storage remain owner and revision scoped", () => {
  const action = file(prefix + "service-actions.ts");
  const sql = file("supabase/migrations/20261203183200_vet_practice_service_drafts.sql");
  const form = file(prefix + "ServiceFields.tsx");
  const catalog = file(prefix + "ServiceCatalog.tsx");
  assert.match(action, /\.eq\("veterinarian_user_id", identity\.userId\)\.eq\("revision", expected\)/);
  assert.match(action, /if \(id === null[^\n]+\n[^\n]+\n[^\n]+\.delete\(\)\.eq\("veterinarian_user_id", identity\.userId\)\.eq\("revision", draftToken\)/);
  assert.match(action, /parseServiceDraft\(raw\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.vet_practice_service_drafts from public, anon, authenticated/);
  assert.match(sql, /draft - array\['token','sector','categories','species','other','name','delivery','price','fee'\]/);
  assert.doesNotMatch(sql, /service_items|is_active/);
  assert.match(form, /window\.sessionStorage\.setItem/);
  assert.match(form, /if \(result === "conflict"\) conflict\.current = true/);
  assert.match(form, /await inFlight\.current/);
  assert.match(catalog, /eq\("veterinarian_user_id",identity\.userId\)/);
  assert.match(catalog, /draftAccount=\{identity\.userId\}/);
});
