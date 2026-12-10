# P0 live release reconciliation — 10 December 2026
Base: 9f3e24cfb1cca94e32e31756dcde8d761f76d5e1. Not an executable deployment approval.
PR 219 is merged and both exact-head checks passed. Current environment preflight: staging 20/20; production 2/20. Production has 18 missing readiness items, not 18 necessarily distinct migrations.

## Reviewed candidate dependency sequence
Confirm each actual database object's definition, data prerequisites and ledger before applying. This list records source identities, not permission to replay blindly. In particular, editor target constraints are not necessarily idempotent; staging already has them. The final permission migration must run after the older membership guard. The hosted staging ledger uses bundle timestamps; do not falsely mark original filenames as applied.
| Source file | Git blob |
|---|---|
| 20261207122500_customer_location_and_animals.sql | aead00417555be9bcad7bf28f550545cc794e3e4 |
| 20261209080500_company_editor_assignments.sql | 11304e7e68d50a0fcd5ace6aa9288cdead2da178 |
| 20261209080600_company_service_offers.sql | 65dd59fed85a96e80cef8d06705e03b1f7915fcc |
| 20261209084200_company_editor_record_selection.sql | ebd07e305d623d6f0a69537ca2483a001b21a22e |
| 20261209085000_product_editor_master_references.sql | e81d412e89aa176e1cbeb20e9e7c2fee421c5c55 |
| 20261209142943_p0_registration_clinic_contract_hardening.sql | fac8b9320decaf136baed19d0e7271c5d70f0c15 |
| 20261209143000_company_management_branding.sql | c4d155e97ee648af61c390b2b3385f41a5cbcd3e |
| 20261209143756_p0_effective_company_membership_dates.sql | 3368e7be18b0e9e949a870d428b39c06e265a8f1 |
| 20261209151000_company_canonical_catalogue_scope.sql | 0232d9df0b7b12c13359cd1af11b476b9d7c97df |
| 20261209155500_vc021_current_company_membership.sql | c9fa25e8a16c428c7abbc8be0f7b2166f80f2de7 |
| 20261209170000_company_inventory_and_customer_preferences.sql | ea1ffcfcc6e5c3ec1032fa57bb826102496c8e06 |
| 20261209180000_enterprise_customer_preferences_inventory_history.sql | 193a73243ad0fdabe86a3f76b11654ab9d19b9bf |
| 20261209200000_notification_queue_claim_safety.sql | 3ef3dbad9a037b5454a92696f3e4560a8d627b04 |
| 20261210070411_p0_final_permission_contract.sql | dd78cfd59fc4cf8272c54ef18c0f0485e6868370 |

Production has the company-profile business-basics ledger entry under a different timestamp; verify actual schema rather than replaying it. Earlier appointment email summary is not assumed installed; verify compatibility of generic V2 notices. Check all earlier prerequisites as well. No production migration was executed.

## New verified security work
Staging migration 20261210070411 preserves both effective date bounds after chronological replay and prevents suspended administrator permissions, including individual grants. Explicit revocations still override grants. Eight new assertions passed after installation. Fresh regression: 15 company-role, 14 workspace, 12 queue, 3 registration guard, 10 positive registration, 6 membership date assertions = 60/60 executed. Enterprise optimization suite (12 assertions) not rerun due to execution restriction; its prior result is historical. Total current executed assertions: 68/68. Positive registration uses synthetic evidence metadata only. No real email or storage upload tested.

## Mandatory gate before production
1. Authorized DBA verifies recovery point and separate storage backup, rehearses restoration in an isolated environment, records evidence and approves rollback. Connector does not expose backup management in this session. Do not create a paid clone without approval or copy private production records into shared test fixtures.
2. Reconcile actual schema and migration ledger; rehearse on an isolated representative database. Verify IDs, membership, existing account and clinic records, foreign keys, and public directory visibility. Drain/pause notification workers before queue migration.
3. Run all rollback-only SQL tests on staging, including the unexecuted suite; verify authenticated browser flows, actual upload, controlled OTP/SMTP, notification delivery, mobile QA, and exact-head CI. Confirm production secrets by presence/target only, never expose values.
4. Apply reviewed migrations with appropriate locks/timeouts under approved maintenance procedure; compare aggregate counts, readiness and public/private access; verify the final membership date and active administrator guard. Roll back via approved recovery procedure if required.
5. Keep open: accounts/receipts, HR notification delivery, admin consolidation, diagnostics, courses, publishing, eligible ordinary marketplace, SEO and design acceptance. Warehouse/branch ledger deferred. No completion claim for these modules.

Backup references: https://supabase.com/docs/guides/platform/backups and https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore.
