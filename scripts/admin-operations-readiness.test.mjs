import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {notificationConfigurationChecks} from '../lib/operations-readiness.ts';
const read=p=>readFileSync(p,'utf8');
test('configuration checks fail closed when values are missing',()=>{
 const result=notificationConfigurationChecks({});
 assert.equal(result.length,8);
 assert.ok(result.every(row=>row.ready===false));
});
test('configuration checks return only names and booleans, never secret values',()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:'https://db.example.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-secret',RESEND_API_KEY:'synthetic-mail-secret',VETCONNECT_NOTIFICATION_FROM:'sender@example.invalid',VETCONNECT_ADMIN_EMAIL:'admin@example.invalid',NEXT_PUBLIC_SITE_URL:'https://site.example.invalid',CRON_SECRET:'synthetic-cron',VERCEL_ENV:'production'};
 const rows=notificationConfigurationChecks(env);
 assert.ok(rows.every(row=>row.ready===true));
 for(const value of Object.values(env).filter(x=>x!=='production'))assert.ok(!JSON.stringify(rows).includes(value));
 assert.ok(rows.every(row=>Object.keys(row).sort().join(',')==='name,ready'));
 assert.equal(notificationConfigurationChecks({...env,VERCEL_ENV:'preview'}).at(-1).ready,false);
});
test('insecure or credential-bearing callback origins fail readiness',()=>{
 for(const url of ['http://example.invalid','https://user:secret@example.invalid','not-a-url']){
  assert.equal(notificationConfigurationChecks({NEXT_PUBLIC_SITE_URL:url}).find(row=>row.name==='HTTPS application URL').ready,false);
 }
});
test('registration queue and action require actual submission, not incomplete drafts',()=>{
 const page=read('app/admin/page.tsx'),review=read('app/admin/reviews/page.tsx'),actions=read('app/admin/actions.ts');
 for(const source of [page,review])assert.ok(source.includes('.not("submitted_at","is",null).not("completed_at","is",null)'));
 assert.ok(actions.includes('!gate.submitted_at||!gate.completed_at'));
 assert.ok(review.includes('registrationQueueError ?'));
 assert.ok(page.includes('usersAllowed && auditAllowed'));
 assert.ok(page.includes('failedMetricSources.add(table)'));
});
