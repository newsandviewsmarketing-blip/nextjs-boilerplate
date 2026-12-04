# Vet-Connect clinical add-on (partial implementation)
Base archive commit: 585cd96f24fddce669cb49a11fe6f9b3e60295c4; includes the supplied seven-file P1/P2 patch. Reconcile with current GitHub head before applying. Copy files to matching paths, review diffs, never replace the entire repository.

Implemented: exact approved-species helper (category helper remains discovery only); species-specific field definitions and input validation helper; gated owner animal registration and list page; candidate SQL for owner-only animal access, grant storage and encounter structure. No clinician access or encounter writes are enabled. No production changes.

Candidate SQL is intentionally outside migrations. Supabase CLI unavailable; generate a proper migration in isolated staging, check existing schema, grants and RLS, and test with synthetic accounts. Do not apply to production. Feature flag VETCONNECT_CLINICAL_PILOT must remain unset until staging tests pass. SQL is not executed or verified. Existing profile and appointment engine are preserved; no new booking engine.

## Ownership lifecycle update (4 Dec)

See the [animal register and clinical history rollout](../vetconnect-animal-records-rollout.md). The add-on candidate includes verified ownership lifecycle SQL in a second review-only file. Isolated SQL tests pass; hosted Preview and private media/clinical write paths are not released.

## Remaining acceptance register
| Requirement | Status / next action |
|---|---|
| Species permissions | helper tested; connect reviewed grants to admin, server and DB; exact animal appointment linkage required |
| Animal registration | gated source only; breed master, age, weight, health card, flock/herd fields, owner lifecycle and integration tests pending |
| Clinical forms | field helper only; encounter UI, server validation and clinician authorization pending |
| Credentials/profiles | prior display gate preserved; actual credential review and clinical authorization pending |
| Autosave/recovery | pending across all forms; secure server drafts, revision conflicts, retry and shared-device tests |
| Appointments | existing source uses advisory locks; staging concurrency, clinic linkage and idempotency verification pending |
| Treatment/prescription | pending; veterinarian-authored immutable issuance, PDF, amendments, withdrawal periods and secure delivery |
| Laboratory/vaccination | pending; orders/results, private attachments, veterinarian-approved schedules and reminders |
| Notifications | existing appointment outbox preserved; clinical events and delivery tests pending |
| Workspaces/graphics | existing P1 patch preserved; gated animal page only; unified role navigation, authentic imagery, responsive QA pending |
| Career/company/products/marketplace/admin/support | reconcile against full SRS; no new implementation in this add-on |
| Security | candidate RLS unexecuted; verify role escalation, cross-owner access, grants, private storage, advisors and rollback |

## Verification
Node 22.16.0: 11 unit tests passed; structure audit 96/96. npm ci --offline failed ENOTCACHED; full lint, typecheck, build, DB integration, RLS, mobile screenshots and exact-head CI not run. No production readiness claim. Run npm ci, npm run check and isolated database acceptance tests before preview. The SQL candidate intentionally denies clinician access; do not weaken it to make UI work.

## Rollback
Unset feature flag; revert add-on source commit. If candidate schema was installed in staging, retain data and revoke access rather than dropping tables; review backup and migration rollback with database owner. Never run destructive rollback on production.
