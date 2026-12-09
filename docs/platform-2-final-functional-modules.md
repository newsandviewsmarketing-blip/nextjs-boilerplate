# VetConnect Platform 2.0 — Complete Pending Functional Modules & Final QA

## Release baseline and mandatory safeguards

7 December 2026. Start from main after merged PRs #184, #186 and #187; #185 closed as superseded. Production OTP request and login/signup verification succeeded earlier today; subsequent merged release runtime is not verified. Preserve approved navy/orange visual identity. One authoritative production Supabase, one email identity, multiple authorized workspaces. Do not change OTP, SMTP, auth templates, redirects, API keys, production environment bindings, existing identity records or security controls without explicit authorization and a rollback plan. Use isolated synthetic fixtures only for write tests; do not connect unreviewed previews to production. No secrets or real customer documents in test evidence.

## Verified status on 7 December 2026

Reviewed production baseline [`3c1b036`](https://github.com/newsandviewsmarketing-blip/nextjs-boilerplate/commit/3c1b0365d9c585d0eab7961c22057d6e114cfcd8). [PR #188](https://github.com/newsandviewsmarketing-blip/nextjs-boilerplate/pull/188/files) changed this specification only. [CI run 769](https://github.com/newsandviewsmarketing-blip/nextjs-boilerplate/actions/runs/47816395881) passed repository audit, lint, source safety tests, TypeScript, build and dependency audit. [Vercel](https://vercel.com/vet-connectpk/vetconnect/CTMVbrFnKjtEWtWyEWEYF77WfEt9) reported that exact production deployment READY.

Signed-out HTTP requests returned 200 for home, registration, veterinarians, clinics, professionals, marketplace, companies and jobs. Registration completion, customer dashboard, professional dashboard and admin reviews returned 307 to sign-in. This confirms route reachability and signed-out behavior. Authenticated acceptance remains pending. A separate Supabase staging project exists. The deployed preview binding and authorized test identities were not verified during this review.

| # | Module | Observed status | Remaining release work |
|---|---|---|---|
| 1 | Customer Registration | Merged, public entry checked | Synthetic new/existing customer OTP, session, draft save, photo, refresh and submit. |
| 2 | Basic forms | Partial | Verify each role’s required fields, shared geography, draft recovery, persistence and duplicate submit. |
| 3 | Customer Dashboard | Partial, protected route checked | Verify own appointment counts and animal access, then integrate remaining health records, orders, receipts and notifications. |
| 4 | Same-email workspace switching | Navigation implemented | Verify same identity round trip, new role application and approval gates. |
| 5 | Professional Profiling | Builder and public directory present | Verify six-step create/edit/publish, private fields and credential display on mobile. |
| 6 | Admin Centre | Review workspace present | Verify decision, correction/resubmission, audit and PVMC publication rules. |
| 7 | Animal Accounts | Clinical pilot implemented | Verify ownership isolation, flock/herd/aquatic workflows, lifecycle, transfers and health cards. |
| 8 | Veterinarian Connectivity | Public directory verified | Verify authenticated booking, provider receipt and eligible species scope. |
| 9 | Clinic & Appointments | Public directory and scheduling code present | Verify clinic staff, availability, concurrent booking, cancellation and rescheduling. |
| 10 | Online Consultation | Implementation under release hold | Verify isolated two-party audio/video, private room access and clinical record delivery. |
| 11 | Marketplace | Public informational catalogue verified | Implement or complete stock, cart, orders and sandbox checkout. |
| 12 | Payments & Wallet | Synthetic checkout code present | Verify provider sandbox, wallet ledger, payment callbacks, refunds and receipts. |
| 13 | Notifications | Registration email and appointment job code present | Verify transactional email and in-app delivery, deduplication and retry. |
| 14 | Database Security | CI source safety tests passed | Verify staging role/ownership matrix, private storage and backup/restore. |
| 15 | Frontend | Public pages render and directory changes merged | Verify mobile layouts, keyboard navigation and zoom. |
| 16 | Backend Integration | Partial | Verify live dependencies and UI-to-database persistence for each enabled action. |
| 17 | End-to-End QA | Exact-head CI and signed-out smoke passed | Run authenticated customer, provider, admin and commerce journeys against confirmed isolated staging. |
| 18 | Production Verification | Deployment READY and public routes checked | Verify signed-in release flows, migration compatibility, monitoring and owner sign-off. |

## Final module register

### 01. Customer Registration & Profile Completion (P0)

- **Baseline:** Merged #186/#187; signed-in recovery unverified
- **Required implementation:** Preserve existing identity; simple customer entry, saved category and animal interests, private photo, review status, retry same account. No CNIC for ordinary customer.
- **Acceptance / tests:** Fresh/existing fixture signup, reload, failed upload, retry, pending/correction/approved routing; one identity, durable profile, no crash.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 02. All Basic Registration Forms (P0)

- **Baseline:** Partial; inventory pending
- **Required implementation:** Customer, vet, professional, student, clinic, lab, company, employer, job seeker and product forms; shared geography, validation, draft recovery, server checks and explicit save/submit.
- **Acceptance / tests:** Required/optional fields, invalid values, slow/offline network, reload, duplicate submit; every enabled form persists to correct owner and shows actionable result.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 03. Customer Dashboard (P0)

- **Baseline:** Merged #187 navigation; runtime pending
- **Required implementation:** Show own animals, appointments, service discovery, health records, orders, receipts and notifications; empty/error/loading states; no dead links or fake active features.
- **Acceptance / tests:** Signed-in empty/populated fixtures, mobile/desktop, every enabled action and cross-account denial; data survives reload.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 04. Single Email Multiple Workspace Switching (P0)

- **Baseline:** Navigation merged; role enrollment unverified
- **Required implementation:** One auth identity with authorized memberships; customer workspace available to eligible accounts; explicit applications for provider/company roles; server-side authorization and review gates.
- **Acceptance / tests:** Switch customer/provider and back without duplicate account; pending/rejected roles cannot gain privileges; direct URL/action negative tests.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 05. Professional Profile Builder (P1)

- **Baseline:** Directory design #184 merged; QA pending
- **Required implementation:** Six steps: identity/photo, intro/skills, experience, education, certifications, CV/job preferences. Experience prominent, location near photo, verified badge only when validated; nonclinical roles distinct.
- **Acceptance / tests:** Create/save/reload/edit/publish; private fields excluded from public projection; credential claims and responsive cards verified.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 06. Admin & Verification Centre (P0)

- **Baseline:** Directory improvements merged; decisions unverified
- **Required implementation:** Unified queue, reference, documents/checklist, approve/reject/correction/pending, next pending, reasons, audit trail, notification and resubmission. PVMC credential verification separate from profile approval.
- **Acceptance / tests:** Each decision and resubmission, authorization, audit entry, publication rules, no unauthorized credential badges.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 07. Animal Account Management (P1)

- **Baseline:** Clinical pilot; full workflow pending
- **Required implementation:** Owner-scoped individual, flock, herd and aquatic records; species/breed, age, weight where relevant, blood group/tests where relevant, lifecycle status, health card; secure ownership transfer and clinical linkage.
- **Acceptance / tests:** Multiple animals, species-specific validation, edit/archive/transfer, owner isolation, secure health card and appointment selection.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 08. Customer to Veterinarian Connectivity (P1)

- **Baseline:** Discovery #182/#183 merged; E2E pending
- **Required implementation:** Search approved public providers by location, species, expertise and service; verified clinical eligibility; connect customer/animal to provider booking or enquiry; display availability only from real data.
- **Acceptance / tests:** Anonymous search and signed-in booking; provider receives own request; unverified/out-of-scope practitioner cannot treat; no private data leakage.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 09. Clinic & Appointment Management (P1)

- **Baseline:** Partial implementation; runtime pending
- **Required implementation:** Clinic owner/staff workspace, publication, services, fees, weekly schedule, holidays, visit type, transactional provider-wide slots, accept/reschedule/cancel, calendar and reminders.
- **Acceptance / tests:** Concurrency, cross-clinic/provider overlap, timezone, requester/provider access, cancellation and accurate slot release.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 10. Online Audio/Video Consultation (P1)

- **Baseline:** Partial; runtime pending
- **Required implementation:** Authorized scheduled consultation room; prepayment if enabled; secure participant admission and expiry; clinical exam, diagnosis, prescription, lab, vaccination and follow-up; no public clinical records.
- **Acceptance / tests:** Synthetic two-party call, denial for outsiders, join/leave/reconnect, permission checks and secure record delivery; no claim of availability before verification.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 11. Marketplace Products, Cart & Orders (P1)

- **Baseline:** Listings partial; checkout unverified
- **Required implementation:** Approved company/product listings, price/stock, cart, order lifecycle, seller ownership, inventory reservation and checkout; regulated products subject to legal and professional controls; distinguish enquiry from sale.
- **Acceptance / tests:** Sandbox cart, stock conflict, duplicate order, order status, cancellation and access; do not expose restricted items or enable live purchase before approvals.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 12. Payment, Wallet & Receipts (P1)

- **Baseline:** Unverified
- **Required implementation:** Sandbox payment adapter, server-derived amounts, idempotent verified callbacks, immutable ledger, authorized refunds, receipt and settlement reconciliation; production activation requires separate approval.
- **Acceptance / tests:** Success/failure/timeout, duplicate callback, amount mismatch, refund and reconciliation; no real charge in QA.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 13. Email & In-app Notifications (P1)

- **Baseline:** Authentication verified historically; transactional delivery pending
- **Required implementation:** Separate transactional templates and event outbox; booking, review, order, payment, clinical and follow-up notifications; recipient scope, retries, deduplication and read status. Do not alter existing authentication SMTP/template settings.
- **Acceptance / tests:** Correct recipient, secure links, duplicate/retry, failed delivery and read/unread; no sensitive document in email.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 14. Database Security & Permissions (P0)

- **Baseline:** Audit pending
- **Required implementation:** RLS and server-side authorization for every mutation, approved public views, private storage, soft delete/audit, backup and migration review; protect existing users and data.
- **Acceptance / tests:** Anonymous/owner/provider/staff/admin matrix, cross-tenant deny, direct action deny, backup/restore rehearsal and migration compatibility.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 15. Mobile & Desktop Frontend (P1)

- **Baseline:** Merged visual changes; visual QA pending
- **Required implementation:** Preserve approved navy/orange design, logo and navigation; consistent forms, cards, city filters and states; real consented photography, responsive crops and accessibility.
- **Acceptance / tests:** 320–1440px, keyboard/focus, 200% zoom, Android/iOS/desktop, no overflow, approved imagery and measured performance.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 16. Complete Backend Integration (P0)

- **Baseline:** Partial; mapping pending
- **Required implementation:** Map each UI action to server/API, database, storage and notifications; shared geography, companies, clinics, diagnostics, jobs/HR and applications; feature flags for unavailable services.
- **Acceptance / tests:** Contract, persistence, error/retry, authorization and approved public listing tests; no broken links, fake results or unconnected buttons.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 17. End-to-End Functional Testing (P0)

- **Baseline:** Earlier CI passed; complete runtime QA pending
- **Required implementation:** Exact-head lint/typecheck/build/unit/security and authenticated isolated-fixture E2E; customer, provider, admin, marketplace and career journeys; record expected/actual and failures.
- **Acceptance / tests:** All critical paths and negative cases pass, no P0/P1 defects, screenshot and test evidence linked. CI alone is insufficient.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

### 18. Final Production Deployment (P0)

- **Baseline:** Not verified for consolidated release
- **Required implementation:** Review schema compatibility, backup/rollback, final exact-head CI and approval; merge reviewed changes, deploy main, verify live domain with controlled smoke tests, monitor errors.
- **Acceptance / tests:** Production deployment Ready plus OTP/session, registration, dashboard, directories and enabled workflows smoke tested; rollback if regression; owner sign-off.
- **Evidence:** Pending exact commit, test run, environment, expected/actual outcome and reviewer.
- [ ] Implementation accepted
- [ ] Automated checks passed on exact head
- [ ] Functional and security acceptance passed

## Delivery dependencies

01/02 → 03/04; 05/06/14 establish provider permissions; 07/08/09 → 10; 11 → 12; 13 and 16 cross-cut all workflows; 15 applies throughout; 17 → 18. Retain old archive and worktree history. No broad rollback or duplicate merges.

## Completion standard

Track Not started / In progress / Implemented—QA pending / Blocked / Verified complete. Each module must have a linked implementation diff, exact-head checks and environment-specific functional evidence. Record known limitations. Do not mark a module complete from documentation, source inspection, a green build, or a merged PR alone. Keep PR draft until release gates satisfied. Production smoke tests use authorized non-destructive operations only. Financial and consultation activation require reviewed configuration and separate approval.
