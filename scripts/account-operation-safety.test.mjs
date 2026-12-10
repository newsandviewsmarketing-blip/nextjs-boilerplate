import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validAnimalIdentityText} from '../lib/animal-identity-input.ts';
test('animal identity accepts local language and rejects invalid fields',()=>{
 assert.ok(validAnimalIdentityText('گائے ۱۲',true));
 assert.ok(validAnimalIdentityText('',false));
 for(const v of ['','   ','a'.repeat(161),'<script>','a\nb','a\u007fb'])assert.equal(validAnimalIdentityText(v,true),false);
});
test('laboratory page and action keep account and selected facility scoped',()=>{
 const p=readFileSync('app/dashboard/laboratory/page.tsx','utf8'),a=readFileSync('app/dashboard/laboratory/actions.ts','utf8');
 assert.ok(p.includes('auth.user.email_confirmed_at'));
 assert.ok(p.includes('messages.lab?ownedLabs.find'));
 assert.ok(p.includes('invalidSelection&&'));
 assert.ok(a.includes('!isAppointmentId(id)||!isAppointmentId(labId)'));
 assert.ok(a.includes('.eq("laboratory_id",labId)'));
});
