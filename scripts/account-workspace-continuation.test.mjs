import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registrationRecoveryLink} from '../lib/account-recovery-link.ts';
const read=p=>readFileSync(p,'utf8');
test('existing provider drafts resume under the same identity',()=>{
 const draft={review_status:'pending',submitted_at:null,completed_at:null};
 for(const role of ['veterinarian','professional','candidate','company','laboratory']){
  assert.equal(registrationRecoveryLink(role,draft).href,'/register/complete');
  assert.equal(registrationRecoveryLink(role,{...draft,completed_at:'today',submitted_at:'today'}).href,'/register/status');
  assert.equal(registrationRecoveryLink(role,{...draft,review_status:'approved'}),null);
  assert.equal(registrationRecoveryLink(role,null),null);
 }
 assert.equal(registrationRecoveryLink('user',draft),null);
 assert.equal(registrationRecoveryLink('super_admin',draft),null);
 assert.equal(registrationRecoveryLink('company',null,true).href,'/register/status');
});
test('account navigation reuses scoped company, laboratory and animal routes',()=>{
 const source=read('app/dashboard/page.tsx');
 for(const text of ['workspaceHasPermission(company,"jobs.manage")','workspaceHasPermission(company,"applicants.manage")','/dashboard/customer/animals','/dashboard/laboratory','!companyWorkspaceResult.error&&linkedCompanies.length===0'])assert.ok(source.includes(text),text);
 assert.ok(read('app/dashboard/laboratory/actions.ts').includes('updated?.id!==id'));
 assert.ok(read('app/register/status/page.tsx').includes('profile?.primary_role==="laboratory"'));
});
test('learning hub does not promise unavailable course credentials or a complete guide',()=>{
 const source=read('app/learn/page.tsx');assert.ok(source.includes('Enrollment, assessment and certificates are not available yet'));assert.ok(source.includes('The separate editorial reference index remains in development'));
});
