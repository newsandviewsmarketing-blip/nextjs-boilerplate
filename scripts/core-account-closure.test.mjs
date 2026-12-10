import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
test('facility edits are explicitly selected and scoped to both facility and owner',()=>{
 const page=read('app/dashboard/page.tsx'),actions=read('app/dashboard/actions.ts'),lab=read('app/dashboard/laboratory/page.tsx');
 assert.match(page,/selectOwnedLaboratory\(data\?\?\[\],params\.lab\)/);
 assert.match(page,/name="laboratory_id" value=\{String\(specialistProfile.id\)\}/);
 assert.match(page,/fieldPrefix="lab_"/);
 assert.match(actions,/\.eq\("id",labId\)\.eq\("owner_id",identity.userId\)\.select\("id"\)\.maybeSingle\(\)/);
 assert.match(actions,/ownershipError\|\|owned\?\.id!==labId/);
 assert.match(actions,/savedLab\?\.id!==labId/);
 assert.match(actions,/city: value\(formData,"lab_city"\)/);
 assert.match(lab,/section=account&lab=/);
});
test('incomplete registrations can resume without a completion and status redirect loop',()=>{
 const layout=read('app/dashboard/layout.tsx'),page=read('app/register/complete/page.tsx'),action=read('app/register/complete/actions.ts'),status=read('app/register/status/page.tsx');
 assert.match(layout,/gate\?\.review_status === "approved"\) return children/);
 assert.match(layout,/gate\.completed_at && gate\.submitted_at/);
 assert.match(page,/gate\?\.completed_at && gate\?\.submitted_at/);
 assert.match(action,/gate\.completed_at && gate\.submitted_at/);
 assert.match(status,/!gate\.completed_at\|\|!gate\.submitted_at/);
});
test('profile saves require active verified identity and an acknowledged update',()=>{
 const a=read('app/dashboard/actions.ts');
 assert.match(a,/!auth\.user\.email_confirmed_at/);
 assert.match(a,/identity\.profile\?\.account_status!=="active"/);
 assert.match(a,/savedProfile\?\.id!==identity\.userId/);
});
test('specialist saves cannot report success for missing or inaccessible rows',()=>{
 const a=read('app/dashboard/actions.ts');
 for(const name of ['savedVet','syncedProfessional','savedProfessional'])assert.ok(a.includes(name+'?.user_id!==identity.userId'));
 assert.ok(read('app/dashboard/page.tsx').includes('section=account&lab="'));
});
