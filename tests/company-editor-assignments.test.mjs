import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("company editor tasks restrict edits to the active assignee and draft states",()=>{
 const sql=read("supabase/migrations/20261209080500_company_editor_assignments.sql");
 assert.match(sql,/enable row level security/);
 assert.match(sql,/where id=p_id and assignee_id=auth.uid\(\) and status in \('assigned','draft','returned'\)/);
 assert.match(sql,/public.can_assign_company_editor\(item.company_id\)/);
 assert.match(sql,/revoke all on public.company_editor_assignments from public, anon, authenticated/);
 assert.doesNotMatch(sql,/grant (?:update|insert|delete) on public.company_editor_assignments/i);
});
test("service offers remain private and independently reviewed",()=>{
 const sql=read("supabase/migrations/20261209080600_company_service_offers.sql");
 assert.match(sql,/enable row level security/);
 assert.match(sql,/where id=p_id and company_id=p_company/);
 assert.match(sql,/public.has_admin_permission\('directories.manage'\)/);
 assert.doesNotMatch(sql,/grant (?:update|insert|delete) on public.company_service_offers/i);
});
test("company and admin use common portfolio and assignment panels",()=>{
 for(const path of ["app/dashboard/company/page.tsx","app/admin/company-profile/[id]/page.tsx"]){
 const s=read(path);for(const component of ["CompanyCatalogueTable","CompanyServiceOffers","CompanyEditorAssignments"])assert.match(s,new RegExp("<"+component));
 }
 assert.match(read("app/dashboard/company-editor/page.tsx"),/\.eq\("assignee_id",user.id\)/);
 assert.match(read("app/dashboard/company/products/[id]/page.tsx"),/<ProductEditorFields/);
});

test("assignment selection uses stable scoped user and catalogue references",()=>{
 const sql=read("supabase/migrations/20261209084200_company_editor_record_selection.sql");
 assert.match(sql,/target_product_id uuid references public.products\(id\)/);
 assert.match(sql,/target_service_id uuid references public.company_service_offers\(id\)/);
 assert.match(sql,/public.can_select_company_editor_user\(p_company,p_assignee\)/);
 assert.match(sql,/Product is outside company scope/);
 assert.match(sql,/Service is outside company scope/);
 assert.match(read("app/components/CompanyEditorAssignments.tsx"),/searchCompanyEditorUsers\(companyId,query\)/);
 assert.match(read("app/dashboard/company-editor/actions.ts"),/assign_company_editor_record/);
});

test("master references are private, typed and shared by both product editors",()=>{
 const sql=read("supabase/migrations/20261209085000_product_editor_master_references.sql");
 assert.match(sql,/category_id uuid references public.master_data_items\(id\)/);
 assert.match(sql,/brand_id uuid references public.master_data_items\(id\)/);
 assert.match(sql,/generic_id uuid references public.generic_substances\(id\)/);
 assert.match(sql,/revoke all on public.product_editor_master_references from public,anon,authenticated/);
 assert.match(sql,/where i.product_id=p_product/);
 assert.match(sql,/where v.product_id=p_product/);
 assert.doesNotMatch(sql,/update public.products /i);
 for(const page of ["app/dashboard/company/products/[id]/page.tsx","app/admin/products/[id]/page.tsx"])assert.match(read(page),/<ProductMasterReferences productId=/);
});
