# Integrated Core Account Audit — 10 December 2026

Base main: 3f0ec5ee4aaf24471b700545b999c2a2041f22bb. PR #222 merged; VetConnect CI and Clinical Add-on QA passed. Vercel production deployment for this base reported READY. That is build evidence, not authenticated browser acceptance.

## Findings and corrections
- Public SiteHeader and MobileNav lacked a sign-out action for logged-in users. Existing private workspace and admin account dropdowns did contain it. Restore a visible button on public, mobile, shared workspace and admin navigation using the existing signOutAction; preserve existing switch-account action and Supabase global sign-out semantics. Add retry feedback if logout cannot be confirmed, rather than reporting a successful redirect.
- User export used role-only permission while user-management page used effective permissions. Use existing effective permission helper, reject non-active accounts centrally, and paginate veterinary records in CSV export. Existing owner/company/facility IDs and private data separation preserved.
- No new API endpoints, no new tables or migrations, no production database writes, no identity merges or deletion. Existing data and integrations retained.

## Read-only database results
| Metric | Staging | Production |
|---|---:|---:|
| Selected P0 readiness checks passing | 20/20 | 2/20 |
| Auth accounts | 2 | 33 |
| Auth without profile / profile without Auth | 0 / 0 | 0 / 0 |
| Primary role without grant | 0 | 0 |
| Duplicate normalized profile-email groups | 0 | 0 |
| Companies | 0 | 6 |
| Company members without profile | 0 | 0 |
| Products without company | 0 | 0 |
| Product inquiry / company mismatch | 0 | 0 |
| Clinic or lab missing linked owner | 0 / 0 | 0 / 0 |
| Veterinarian without professional record | 0 | 0 |
| Unverified Auth accounts | 0 | 4 |
| Incomplete registration drafts | 2 | 10 |
| Fully submitted pending reviews | 0 | 0 |
| Master reference items | 223 | 224 |
| Duplicate active labels within category/parent | 0 | 0 |
| Missing master parent | 0 | 0 |
| RLS enabled for inspected existing tables | 17/17 | 12/12 |
| Anonymous visibility on eight selected private tables | 0 rows on each | 0 rows on each |

See supabase/preflight/20261210_identity_integrity_audit.sql for aggregate queries. Counts are not full consistency proofs. Normalized names are not legal identities; do not merge on name alone. Staging and production item counts differ; legitimate changes and drift must be reconciled by canonical IDs, not by forcing equal counts.

## Remaining release blockers
Production lacks 18 readiness items: animal records and appointment animal linkage, customer locations/preferences, company services/editor assignments/branding/leadership, product master/regulatory linkage, inventory and history, current membership guard, verified registration guard, category-specific evidence contract, clinic publication guard, queue claim and acknowledgement V2. The source migration ledger and actual production schema need controlled reconciliation, verified backup and isolated restore. No live migrations attempted.
Admin user list remains a capped 1000-account view; assigned-role RLS for delegated administrators and large-list/filter completeness need further functional QA. CSV permission correction is not a complete admin audit. Remaining security-definer views and direct RPC grants require targeted review.
Hosted Auth OTP and email delivery, HR/career/appointment notification delivery, authenticated desktop/mobile login/logout and cross-role E2E, actual private file upload, full diagnostic reports, Vets Guide editorial publishing, accounts/receipts, courses/certificates, SEO and recovery remain open. Warehouse expansion deferred. No real emails sent or real credentials accessed in this audit.
Public website was inspected without an authenticated session; remote private pages could not be loaded by the public web reader. No browser test of the new UI was performed. Run latest CI and preview, then test sign-out, back navigation, reload, another account, and retained permissions on authorized test sessions before release.
