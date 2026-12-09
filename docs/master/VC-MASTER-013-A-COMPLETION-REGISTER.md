# Enterprise completion register — 9 December 2026

Status terminology: IMPLEMENTED = source change exists; CHECKED = locally executed tests support limited claims; OPEN = not completed or not proven. Do not equate source tests with live acceptance.

| ID | Priority / module | Current candidate | Remaining acceptance | Responsible role |
|---|---|---|---|---|
| E01 | P0 Reconcile sources | CHECKED; two GitHub archives identical after stripping root; prior consolidated source retains 11 additional and 25 changed files | Compare with actual current GitHub main before merging | Release lead |
| E02 | P0 Database synchronization | All 87 migration files retained, updated enterprise preflight | Reconcile full ledger/objects in staging and production; no blind replay | DBA |
| E03 | P0 Identity/role security | Existing current membership fix preserved; admin counts and role filters changed to assigned roles; separate private customer preferences | Full role grants/revocation, historical role reconciliation, pending provider/workspace navigation and admin RLS count checks | Security lead |
| E04 | P0 Customer & animals | Existing registration/location/animal code preserved; independent preference RPC and table | Apply migrations; OTP and owner/group/health-card E2E | Product/QA |
| E05 | P0 Vet/clinic/booking | Prior PVMC draft and appointment validators retained | Real credential review, branch/staff scope, atomic booking across paths, appointment emails, mobile E2E | Clinical/QA |
| E06 | P1 Company services/products | Canonical IDs, management, branding, catalogue, assignments and packaging fixes retained | Actual database sync, owner/editor/admin review, approval and PDF E2E | Business/QA |
| E07 | P1 Inventory | Prior private count recovered; append-only count history and owner UI added | 12 new SQL assertions passed in rollback; repeat on migrated staging; warehouse, variant, batch, reservation and transfer design remain open | Inventory/DBA |
| E08 | P1 HR, CV, notifications | Existing career, CV, outbox and cron preserved | Delivery, retries, opt-in and expiry verification; no new notification service | Career/Operations |
| E09 | P1 Master admin | Enterprise header and assigned-role counts/filters/export, CSV formula protection | Admin RLS, pagination consistency, unified review and error monitoring | Admin/Security |
| E10 | P1 Accounts | Existing consultation foundation retained | Gateway sandbox, balanced accounting, receipts, settlement and reconciliation | Finance/QA |
| E11 | P1 Backups/recovery | Runbook and gate checklist included | Authorized operator verifies DB and storage backups, isolation, retention and restore drill | DBA/Release |
| E12 | P2 Marketplace/warehouse | Existing enquiry and reference routes retained | Ordinary eligible goods only; orders, locations, movements and reconciliation not implemented | Product/Finance |
| E13 | P2 Courses/diagnostics/Vets Guide | Existing learning, lab, guide foundations retained | Courses/enrolments/certificates, authorized lab request/result linkage, reviewed publication editions | Education/Clinical/Editorial |
| E14 | P2 SEO/social/ads | Approved companies/labs sitemap, job expiry/noindex, Pakistan date boundary | Search Console, coverage, Core Web Vitals, social previews and publisher compliance; account verification | SEO/Editorial |
| E15 | P2 Design | Existing layouts preserved; customer focus and responsive text refinements; enterprise admin header | Full mobile/desktop visual review, contrast and accessibility test; not full redesign | UX/QA |
| E16 | P0 Release | Source archive + manifest; syntax and available source tests | Locked install, lint/typecheck/build, 12 blocked DB suites, repeat SQL on synchronized staging, browser E2E, CI, backup/recovery approval | Release/QA |

Each owner is a suggested responsibility, not a claim that an individual has been assigned. Every row needs exact release SHA, migration history, Field Register IDs, actual result and reviewer before closure. See the embedded original Master Plan and Field Register, and the historical workspace closure report.
