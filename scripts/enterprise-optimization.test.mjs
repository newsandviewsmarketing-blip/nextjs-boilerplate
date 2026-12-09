import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pakistanDate,isOpenJob,publicIndexPath} from '../lib/public-indexing.ts';
const read=p=>readFileSync(p,'utf8');
test('Pakistan date drives job deadline consistently at the UTC boundary',()=>{
 assert.equal(pakistanDate(new Date('2026-12-09T19:01:00Z')),'2026-12-10');
 assert.equal(isOpenJob('2026-12-09','2026-12-10'),false); assert.equal(isOpenJob('2026-12-10','2026-12-10'),true); assert.equal(isOpenJob(null,'2026-12-10'),true); assert.equal(isOpenJob('not-a-date','2026-12-10'),false);
});
test('public sitemap expands approved companies and labs and excludes expired jobs and sample links',()=>{
 const sitemap=read('app/sitemap.ts'); assert.match(sitemap,/\["public_company_directory","id","\/companies\/",false\]/); assert.match(sitemap,/\["public_laboratories","slug","\/labs\/",true\]/); assert.match(sitemap,/deadline\.is\.null,deadline\.gte/); assert.equal(publicIndexPath('/companies/','sample-1'),null); assert.equal(publicIndexPath('/labs/','../private'),null); assert.equal(publicIndexPath('/labs/','approved-lab'),'/labs/approved-lab'); assert.match(read('app/jobs/[slug]/page.tsx'),/robots: job.is_sample \|\| !isOpenJob/);
});
test('customer preferences use separate private data and do not mutate verification or roles',()=>{
 const sql=read('supabase/migrations/20261209180000_enterprise_customer_preferences_inventory_history.sql'); const rpc=sql.split('create or replace function public.save_customer_workspace_preferences')[1].split('-- Append-only')[0];
 assert.match(rpc,/auth.uid\(\)/);assert.match(rpc,/email_confirmed_at is not null/);assert.doesNotMatch(rpc,/primary_role|user_roles|registration_profile_details/);assert.match(sql,/revoke all on public.customer_workspace_preferences from public,anon,authenticated/);assert.match(read('app/dashboard/customer/actions.ts'),/save_customer_workspace_preferences/);assert.match(read('app/dashboard/customer/page.tsx'),/from\("customer_workspace_preferences"\)/);
});
test('inventory count history is private and does not grant write access to ordinary roles',()=>{
 const sql=read('supabase/migrations/20261209180000_enterprise_customer_preferences_inventory_history.sql');assert.match(sql,/after insert or update or delete on public.company_product_inventory/);assert.match(sql,/revoke all on public.company_inventory_count_history from public,anon,authenticated/);assert.doesNotMatch(sql,/grant (insert|update|delete|all) on public.company_inventory_count_history/i);assert.match(sql,/company_has_permission\(company_id,'products.manage'\)/);assert.match(read('app/dashboard/company/products/[id]/page.tsx'),/from\("company_inventory_count_history"\)/);
});
test('admin role metrics and exports use assigned roles, not navigation role',()=>{
 const page=read('app/admin/page.tsx'), users=read('app/admin/users/page.tsx'), exp=read('app/admin/users/export/route.ts');assert.match(page,/requireCount\("customers","user_roles","user_id"/);assert.match(page,/requireCount\("candidateAccounts","user_roles","user_id"/);assert.match(users,/roleMap.get\(profile.id\).*includes\(params.role\)/);assert.match(exp,/roleMap.get\(profile.id\).*includes\(role\)/);assert.match(exp,/private, no-store/);
});
