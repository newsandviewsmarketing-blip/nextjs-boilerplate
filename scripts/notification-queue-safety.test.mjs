import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {productionEmailEnabled,acceptanceId,appointmentNotice} from '../lib/notification-delivery.ts';
const read=p=>readFileSync(p,'utf8');
test('outbound email denies unknown and non-production environments',()=>{
 for(const environment of [undefined,'','development','preview','staging'])assert.equal(productionEmailEnabled(environment),false);
 assert.equal(productionEmailEnabled('production'),true);
 for(const route of ['career-alerts','appointment-notifications'])assert.match(read(`app/api/cron/${route}/route.ts`),/!productionEmailEnabled\(process.env.VERCEL_ENV\)/);
});
test('provider acceptance needs a real bounded reference',()=>{
 for(const payload of [null,undefined,{},[],{id:123},{id:' '},{id:'x'.repeat(201)}])assert.equal(acceptanceId(payload),null);
 assert.equal(acceptanceId({id:' abc '}),'abc');
});
test('appointment emails use generic notices, not clinical/customer fields',()=>{
 assert.equal(appointmentNotice('request_received'),'You have a new appointment request.');
 assert.equal(appointmentNotice('private record'),'An appointment status has changed.');
 const route=read('app/api/cron/appointment-notifications/route.ts');
 assert.doesNotMatch(route,/message\.body_text/);assert.match(route,/email_confirmed_at/);assert.match(route,/account_status!=="active"/);assert.match(route,/p_claim_token:message.claim_token/);assert.match(route,/acknowledged!==true/);
});
test('queue v2 guards acknowledgement and legacy worker against a different claim',()=>{
 const migration=read('supabase/migrations/20261209200000_notification_queue_claim_safety.sql');
 assert.match(migration,/claim_token=gen_random_uuid\(\)/);assert.match(migration,/where id=p_id and delivery_status='processing' and claim_token=p_claim_token/);
 assert.match(migration,/where id=p_id and delivery_status='processing' and claim_token is null/);assert.match(migration,/first_attempt_at<=now\(\)-interval '20 hours'/);assert.match(migration,/Provider acceptance reference required/);assert.match(migration,/from public,anon,authenticated;/);assert.match(migration,/to service_role;/);
});
