# PR #216: conservative integration candidate

Base main: `7f1ad793c2299fa0b11198ea73255852ae556eb6`
Original ZIP: `f51ea05da15f59f844bf7c1053a5cba7d686e623`
Archive: `backup/pr216-original-f51ea05`

The tree comparison found 211 incoming changes already identical on main. This candidate starts from the exact main tree, retains existing APIs, auth/OTP, permission rules and database migrations, and integrates only narrowly scoped changes. No migrations are executed by this change. The original ZIP is retained for later review; a merge commit must not be interpreted as acceptance of deferred changes.

## Included
- lib/appointment-input.ts
- app/dashboard/appointments/actions.ts
- app/dashboard/appointments/page.tsx
- app/vets/actions.ts
- app/vets/AppointmentRequestForm.tsx
- app/vets/[id]/page.tsx
- lib/public-indexing.ts
- app/jobs/page.tsx
- app/jobs/[slug]/page.tsx
- app/dashboard/company/page.tsx: prevent same-page redirect loops and distinguish unavailable sections from empty counts; inventory query and UI deliberately excluded.
- package.json: retain main scripts and dependencies; append the new focused input-safety test only.
- scripts/pr216-input-safety.test.mjs: focused validation tests.

## Deferred from original ZIP (not part of this candidate)
- RELEASE-MANIFEST.json
- START-HERE.md
- UPDATE-INSTRUCTIONS.txt
- app/admin/layout.tsx
- app/admin/page.tsx
- app/admin/products/actions.ts
- app/admin/users/export/route.ts
- app/admin/users/page.tsx
- app/components/CompanyCatalogueTable.tsx
- app/components/ProductEditorFields.tsx
- app/dashboard/actions.ts
- app/dashboard/company/actions.ts
- app/dashboard/company/products/[id]/page.tsx
- app/dashboard/company/workspace.ts
- app/dashboard/customer/actions.ts
- app/dashboard/customer/customer-workspace.module.css
- app/dashboard/customer/page.tsx
- app/register/complete/actions.ts
- app/register/complete/page.tsx
- app/register/page.tsx
- app/sitemap.ts
- docs/master/ENTERPRISE-RELEASE-GATES.md
- docs/master/LOCAL-TEST-OUTPUT.txt
- docs/master/RELEASE-SUMMARY.md
- docs/master/STAGING-SQL-RESULTS.txt
- docs/master/VC-MASTER-013-A-COMPLETION-REGISTER.md
- docs/master/VC-MASTER-013-A.md
- docs/master/VetConnect_Master_Architecture_Development_Plan.docx
- docs/master/VetConnect_Master_Field_and_Integration_Register.xlsx
- docs/workspace-closure/LOCAL-TEST-OUTPUT.txt
- docs/workspace-closure/RELEASE-REPORT.md
- docs/workspace-closure/STAGING-SQL-RESULTS.txt
- docs/workspace-closure/WORKSPACE-E2E.md
- docs/workspace-closure/company_e2e_checklist.md
- docs/workspace-closure/company_seed_staging.sql
- lib/product-input.ts
- scripts/create-release-manifest.mjs
- scripts/enterprise-optimization.test.mjs
- scripts/registration-category.test.mjs
- scripts/workspace-closure.test.mjs
- supabase/migrations/20261209170000_company_inventory_and_customer_preferences.sql
- supabase/migrations/20261209180000_enterprise_customer_preferences_inventory_history.sql
- supabase/preflight/20261209_enterprise_preflight.sql
- supabase/preflight/20261209_full_workspace_preflight.sql
- supabase/tests/enterprise_optimization_qa.sql
- supabase/tests/workspace_closure_qa.sql

Registration, new stock and customer preference RPCs, administrative permission changes, product persistence changes, generated source-package reports and SQL files require separate review and staging verification. No production database schema, credentials, or data were changed. Existing API and RPC names are retained in the selected appointment and company changes. Sitemap source expansion is deferred. No claim of complete enterprise integration or passed CI is made here.

## Acceptance gates
Run GitHub CI on the integrated head, verify company workspace behavior on data-fetch failure, test registration/OTP, appointment creation/cancel/reschedule, public jobs, and verify Preview against staging with synthetic records. Do not merge into main until checks and functional QA are successful. Regenerate the release manifest for the eventual release package; do not reuse ZIP test outputs as evidence for this integrated tree.
