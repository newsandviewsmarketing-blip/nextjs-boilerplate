import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {authEmailCallback, safeAuthNext, otpEmailError} from '../lib/auth-email-flow.ts';
const read=p=>readFileSync(p,'utf8');
test('approved internal next paths and external redirect denial',()=>{
 for(const x of ['https://outside.invalid','//outside.invalid','/\\outside.invalid','/%5coutside.invalid','/dashboard/../login','/login','/dashboard\n'])assert.equal(safeAuthNext(x),'/dashboard');
 for(const x of ['/dashboard/company','/dashboard/clinics','/register/complete','/career','/update-password','/jobs/test#apply-job','/vets/vet/service-appointment?mode=clinic'])assert.equal(safeAuthNext(x),x);
});
test('password recovery, signup and preview callbacks preserve approved destination',()=>{
 const c={productionUrl:'https://www.vetconnect.com.pk'};
 assert.equal(authEmailCallback('https://outside.invalid',c,'/update-password'),'https://www.vetconnect.com.pk/auth/confirm?next=%2Fupdate-password');
 assert.equal(authEmailCallback(null,{isPreview:true}),undefined);
 assert.equal(authEmailCallback('https://vetconnect.com.pk',{isPreview:true,branchUrl:'preview.example.invalid'},'/dashboard/clinics'),'https://preview.example.invalid/auth/confirm?next=%2Fdashboard%2Fclinics');
 assert.equal(authEmailCallback(null,{isDevelopment:true,productionUrl:'http://localhost:3000'}),'http://localhost:3000/auth/confirm');
});
test('rate limit errors do not disclose raw internal provider details',()=>{
 assert.match(otpEmailError({status:429,message:'internal'}),/Too many/);
 assert.doesNotMatch(otpEmailError({message:'internal stack trace'}),/internal stack trace/);
});
test('signup and resend route into existing verification flow and never create on resend',()=>{
 const a=read('app/auth/actions.ts'),r=a.slice(a.indexOf('export async function resendEmailOtpAction'),a.indexOf('export async function verifyEmailOtpAction'));
 assert.match(r,/shouldCreateUser: false/);assert.match(a,/redirectTo: await getEmailCallback\("\/update-password"/);assert.doesNotMatch(a,/\$\{origin\}\/auth\/confirm/);
 assert.match(read('app/auth/confirm/route.ts'),/next!=="\/update-password"/);
});
test('OTP templates match code verification and recovery retains link',()=>{
 for(const name of ['confirm-signup','magic-link-otp']){const html=read(`supabase/email-templates/${name}.html`);assert.match(html,/\{\{ \.Token \}\}/);assert.doesNotMatch(html,/ConfirmationURL|TokenHash/);}
 assert.match(read('supabase/email-templates/reset-password.html'),/\{\{ \.ConfirmationURL \}\}/);
});
test('registration notices check actual recipient, use bounded requests and avoid review notes',()=>{
 const n=read('lib/registration-notifications.ts');assert.match(n,/email_confirmed_at/);assert.match(n,/account_status==="active"/);assert.match(n,/productionEmailEnabled/);assert.match(n,/AbortSignal.timeout/);assert.match(n,/Idempotency-Key/);assert.match(n,/acceptanceId/);assert.doesNotMatch(n,/input\.reason|input\.email|input\.name/);
});
