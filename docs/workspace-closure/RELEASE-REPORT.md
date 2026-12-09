# VetConnect Pakistan — Consolidated Workspace Closure Candidate

**9 December 2026 | Release candidate, not production-approved.**

## Scope and provenance
Both supplied GitHub source archives contain identical relative paths and identical bytes for every extracted file. This package uses the pinned PR #215 source (`8b93a4237d3ac0878644685ffcb22a25668ce610`) as its base and includes subsequent local changes. It is a complete Next.js source tree, not a migration-only overlay. The new local changes have not been pushed or deployed. Previously passed GitHub CI for PR #215 is evidence for the base, not this modified source tree. Do not replace a newer main branch without reviewing differences.

## Changes and coverage
| Area | Work in this candidate | Remaining verification |
|---|---|---|
| Customer | Verified-email dashboard onboarding text aligned; editable private customer preferences, saved animal write confirmation; existing map location and animal migrations retained | Browser registration/OTP, edit/reload, map and appointment journey |
| Veterinarian | Post-OTP correction form using existing education, practice area, institution, PVMC validators; PVMC declaration required before practitioner submission; no automatic clinical privileges | Real email and evidence upload; administrator review; approved service availability |
| Appointment | Shared strict calendar/UUID/time/mode validation; invalid dates cannot crash week calendar; missing saved animals reported while manual species input remains available | Authenticated booking/confirmation/rescheduling/cancellation, concurrency, notifications; actual payment and consultation services |
| Company | Prevent repeated self-redirects on failed data queries; affected editor sections paused instead of saving empty records; canonical company scope retained; PR #215 current membership fix included | Production schema sync, owner/editor/admin profile/save/reload, management and PDF tests |
| Products | Preserve eight existing pack/presentation fields across create/edit; unchanged regulatory reference not resubmitted; admin hidden regulatory input cannot silently overwrite; private per-product stock quantity with revision checks and canonical FK | Real catalogue approval, regulatory review, stock count editing and mobile checks |
| Professionals | Existing professional profile builder, education, skills and CV workflows retained; no replacement of existing professional forms | Full browser regression |
| Clinical records | Existing gated clinical pilot code retained; customer-owned animals supported by existing migration | Clinical encounters, prescriptions, lab reports and other pilot-dependent features are not production-certified |

Inventory is a private manually recorded count per product with selected unit, not warehouse/variant/batch stock management or an order reservation system. No automatic stock deduction on inquiries. Existing consultation/checkout code includes test/pilot paths; real payment gateway, video delivery, clinical authorization and notifications are not confirmed operational by this release.

## Evidence
- Input ZIP integrity: both pass CRC; extracted content identical.
- Repository structure audit: 96 required entries passed.
- Clinical integration preflight: Node 22, lockfile declarations, required files and pilot gate passed.
- Local source test command: 239 entries, 227 passed; 12 database suites blocked at import because `@electric-sql/pglite` could not be installed. No assertion failure among executed checks. Local registry lookup failed with EAI_AGAIN; full lint, typecheck, build and dependency audit are not verified for this candidate.
- TypeScript transpile syntax check: 321 .ts/.tsx implementation files, no syntax diagnostics. This is not full typechecking.
- Earlier PR #215 staging transaction: 15/15 role assertions passed (current/non-current membership, inactive company, cross-company, public/private projection). Earlier GitHub CI and Clinical add-on QA passed at base commit only.
- Current staging transaction: applied existing customer animal/location, management/branding, canonical catalogue and membership migrations plus new inventory/preferences migration; 14/14 SQL assertions passed (private stock insert/update/revision, stale update rejection, cross-company rejection, customer preferences preservation, animal/location saves, customer/former/anonymous denial). Rollback-only. No persistent changes to production or staging intended.
- Current browser end-to-end testing not executed: isolated authenticated preview, test email/OTP, payment/video credentials and complete installed dependencies required.

## Database release blockers verified before packaging
Production has 6 companies; staging had no company fixtures. Customer locations, clinical_animals, vet_appointments.customer_animal_id are missing from both. Company services, editorial assignments and product master references exist in staging but were absent in production; management visibility/branding, leadership projection, canonical product_regulatory.company_id and current membership fix were absent in both. Earlier checks showed migration ledger drift despite staging objects existing. New inventory/preferences objects are in this source release, not installed in either database. Do not infer successful synchronization from code presence.

## Required migration review (in repository order)
Run `supabase/preflight/20261209_full_workspace_preflight.sql` in each environment. Reconcile the entire historical migration ledger and objects, not just these known gaps:
1. `20261207122500_customer_location_and_animals.sql`
2. `20261207144500_vet_appointment_email_summary.sql` (verify definition first)
3. `20261209064225_company_profile_business_basics.sql` (verify already-present definition)
4. `20261209080500_company_editor_assignments.sql`
5. `20261209080600_company_service_offers.sql`
6. `20261209084200_company_editor_record_selection.sql` (may conflict if existing constraint is replayed)
7. `20261209085000_product_editor_master_references.sql`
8. `20261209143000_company_management_branding.sql`
9. `20261209151000_company_canonical_catalogue_scope.sql`
10. `20261209155500_vc021_current_company_membership.sql`
11. `20261209170000_company_inventory_and_customer_preferences.sql`
Use a reviewed migration procedure; do not blindly rerun every file, mark a migration applied based on object names alone, or use a destructive reset. Verify prerequisites and exact definitions first. All historical migrations from both source uploads remain included and unchanged.

## Deployment (mandatory gate, do not upload blindly to production)
1. Create a review branch from your current GitHub main; compare the supplied source against current main. Merge only reviewed changes; keep environment variables and credentials outside the ZIP. Preserve the package-lock and migrations. If starting from a ZIP, initialize/use a Git checkout before `npm run release:check` (that script uses git ls-files).
2. Install Node 22 and run `npm ci`, `npm run audit`, `npm run lint`, `npm test`, `npm run typecheck`, `npm run build`, `npm run security:audit`. All must pass at the exact final commit. Run CI in GitHub.
3. Confirm a separate Vercel staging preview uses only the staging Supabase project, and check the staging project ref before any writes. Take verified backups and reconcile missing migration dependencies in staging first. Confirm data counts, RLS/grants and schema cache.
4. Create disposable staging Auth accounts via authorized test email/password workflow. `company_seed_staging.sql` in this directory is the previous company-only seed for five synthetic accounts and must only run in staging after its stated preconditions. Separately create a test veterinarian using the normal registration flow and an actual controlled test mailbox for OTP. Do not copy production customer data or credentials. Run `supabase/tests/vc021_role_qa.sql` and `supabase/tests/workspace_closure_qa.sql` in staging after required migrations. Both roll back.
5. Execute `WORKSPACE-E2E.md` and `company_e2e_checklist.md`. Record pass/fail screenshots, release SHA, timestamps, schema versions and test actors. Do not label the system complete or error-free until these gates pass.
6. Production only after explicit release approval, backup verification, migration reconciliation and staging acceptance. Apply verified missing migrations in dependency order, verify counts/security, deploy exact tested source, smoke test and monitor. If verification fails, stop rollout. Roll back to a compatible earlier frontend if appropriate; prefer forward DB fixes or operator-approved tested recovery. Do not automatically drop populated schema or restore a backup over newer writes.
