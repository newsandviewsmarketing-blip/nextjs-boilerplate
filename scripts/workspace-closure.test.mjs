import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isAppointmentDate,isAppointmentTime,isAppointmentId,isBookingMode} from '../lib/appointment-input.ts';
const read=p=>readFileSync(p,'utf8');
test('appointment input rejects impossible dates, invalid times and IDs',()=>{
 assert.equal(isAppointmentDate('2026-02-30'),false);assert.equal(isAppointmentDate('2026-13-01'),false);assert.equal(isAppointmentDate('2028-02-29'),true);assert.equal(isAppointmentDate('2026-12-09'),true);assert.equal(isAppointmentDate(['2026-12-09']),false);
 assert.equal(isAppointmentTime('24:00'),false);assert.equal(isAppointmentTime('12:60'),false);assert.equal(isAppointmentTime('09:30'),true);assert.equal(isAppointmentId('------------------------------------'),false);assert.equal(isAppointmentId('a2100000-0000-4000-8000-000000000001'),true);assert.equal(isBookingMode('unknown'),false);assert.equal(isBookingMode('farm_visit'),true);
});
test('company data dependency errors cannot create a dashboard redirect loop or enable unsafe edits',()=>{
 const page=read('app/dashboard/company/page.tsx');assert.doesNotMatch(page,/redirect\(/);assert.match(page,/unavailableSections.add\("profile"\)/);assert.match(page,/canManageCompany && !unavailableSections.has\("profile"\)/);assert.match(page,/Some company data is unavailable/);
});
test('customer preference and animal saving are linked to authenticated owner',()=>{
 const page=read('app/dashboard/customer/page.tsx'),actions=read('app/dashboard/customer/actions.ts');assert.match(page,/action=\{saveCustomerPreferences\}/);assert.match(actions,/db.rpc\("save_customer_workspace_preferences"/);assert.match(actions,/owner_id: user.id/);assert.match(actions,/error \|\| !data/);
});
test('veterinary draft recovery uses existing validators and does not grant verification',()=>{
 const page=read('app/register/complete/page.tsx'),action=read('app/register/complete/actions.ts');assert.match(page,/action=\{replaceVeterinarianRegistrationDraftAction\}/);assert.match(action,/registrationExtraFields\(formData,"veterinarian",""\)/);assert.match(action,/metadata.pvmc_declaration!=="true"/);assert.match(action,/confirm_replacement/);
});
test('private stock tracking requires canonical product identity and revision checks',()=>{
 const sql=read('supabase/migrations/20261209170000_company_inventory_and_customer_preferences.sql');assert.match(sql,/foreign key\(product_id,company_id\) references public.products\(id,company_id\)/);assert.match(sql,/coalesce\(old_revision,0\)<>p_expected_revision/);assert.match(sql,/revoke all on public.company_product_inventory from public,anon,authenticated/);assert.match(sql,/public.company_has_permission\(p_company,'products.manage'\)/);assert.match(sql,/registration_profile_details.category_details\|\|excluded.category_details/);
});
test('product create and edit preserve all structured packaging fields',()=>{
 const editor=read('app/components/ProductEditorFields.tsx'),input=read('lib/product-input.ts'),actions=read('app/dashboard/company/actions.ts'),page=read('app/dashboard/company/products/[id]/page.tsx');for(const key of ['presentation','packaging_type','pack_size_value','pack_size_unit','vaccine_type','concentration_value','concentration_unit','administration_route']){assert.ok(editor.includes(`name="${key}"`),key);assert.ok(input.includes(`formData.has("${key}")`),key);assert.ok(actions.includes(`formData.has("${key}")`),key);assert.ok(page.includes(key),key);}assert.match(actions,/regulatoryNumber !== \(currentRegulatory\?\.registration_number/);assert.match(read('app/admin/products/actions.ts'),/canReviewRegulatory && formData.has\("regulatory_number"\)/);
});
