# Email verification QA
6 December 2026 · VetConnect · staging/Preview

## Observed
The Android verification screen asked for a six-digit code. The email that arrived in the inbox contained only a Supabase "Confirm email address" link. A scoped read-only staging check confirmed the email was verified, but there was no completed sign-in, saved customer details, photo, or submitted registration. Do not call this a delivery failure or a successful dashboard test. Do not reuse confirmation links from chat or log tokens.

## Application change
Keep one login form. Tell users to open the confirmation or sign-in link in the browser they used, or enter a code if their message includes one. The first registration screen has two entry choices: Customer, or Professional / Careers / Business. On the latter, a professional can make a profile without veterinary booking, students and job seekers go to Careers, companies and HR go to hiring/business tools, and eligible veterinarians/clinics use the clinical provider path. Roles, required evidence and permissions are unchanged.

## Auth configuration to verify before merge
1. In the **staging** Supabase Authentication → Email Templates settings, review both **Confirm signup** and **Magic Link**. If a six-digit code is the intended default, render `{{ .Token }}` in both, with a clear expiry note. If keeping link support, preserve the verified Supabase link flow as an alternative. The change to UI copy does not change the auth templates.
2. Check the configured Site URL and Redirect URLs against the exact isolated QA host. Validate any confirmation link lands in the same staging application/browser and resumes the existing account through the existing server confirmation route. Do not use a broad allowlist, disable email confirmation, or point staging to the live site's dashboard. See https://supabase.com/docs/guides/auth/auth-email-templates .
3. Test a new fictional signup and an existing fictional sign-in in a controlled inbox. Record email receipt, verification and session creation separately; then test draft persistence, review submission and correct customer landing. Also test a recently expired email and resend. Confirm no duplicate account or accidental provider privileges. Do not change Production Auth settings until the staging pairing passes.

## Follow-up: sign-in link returned to localhost
Staging Auth logs for the reported test window showed the fallback target as localhost:3000 and subsequent email request rate limiting (429). The app now explicitly requests /auth/confirm on an approved current deployment or stable branch origin. For repeated staging use, open the stable branch URL and allow exactly this URL in staging Supabase Authentication → URL Configuration:

`https://vetconnect-git-qa-customer-registration-combined-vet-connectpk.vercel.app/auth/confirm`

Then verify once with a fresh verification email after the provider limit clears. The current application does not raise or bypass mail limits. If Supabase still falls back, inspect that project's Site URL and redirect allowlist before retrying. Do not use a stale one-time link, and do not weaken Production rules.
