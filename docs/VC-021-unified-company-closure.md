# VC-021: Unified Company Module Integration & Production Closure

Status: implementation in progress; not approved for production. 2026-12-09.
Parent work: PR #212 (company management and branding); this branch includes that work.
Canonical identity: companies.id. Personal account IDs are not company IDs.
Historical links are retained for migration, compatibility and review; no automatic ownership claims or destructive deduplication.

## Resource and dependency register

| Resource | Canonical linkage | Current action / release gate |
|---|---|---|
| GitHub main / PR #212 / VC-021 | revision SHA | one reviewed release, CI for exact head |
| Supabase production | companies.id | read-only inventory; missing service/editor/master-reference schemas; backup and migration preflight |
| Supabase staging | synthetic company IDs | empty business tables at last audit; provision synthetic fixtures and role-specific sessions |
| Vercel preview/production | exact commit + environment | verify staging binding, preview smoke test; production promotion only after gates |
| Registration / auth | auth identity + company_members.company_id | verify OTP, ownership claims, multi-company selection; never infer ownership |
| Company profile | companies + company_profile_content | canonical profile preferred, legacy classification fallback only where missing |
| Management | company_private_contacts.id + company_id | PR #212 migration; explicit public fields, audit, deactivate/reactivate |
| Products | products.id + company_id | canonical listing, create, edit, delete; review moderation |
| Inquiries | product_inquiries.company_id + product_id | canonical query and RLS; requester access preserved |
| Regulatory | product_regulatory.product_id + company_id | canonical backfill, scope and identity guard; test old clients and evidence links |
| Services | company_service_offers.company_id | missing production dependency; reviewed does not automatically mean public |
| Editorial assignments | company_editor_assignments.company_id | missing production dependency; keep scoped draft/review model |
| Master references | product_editor_master_references.product_id | missing production dependency; category, brand, generic ID validation; ingredient/variant workflows require additional QA |
| Jobs/applicants | jobs.company_id | canonical listing already present; verify creation and all permissions |
| Public directory | approved company/product IDs | verify safe projection and legacy URL compatibility |
| PDF / branding | company_id | PR #212; confidential versus public test and print output |
| Storage | company/record scope + bucket policies | inventory logo, evidence and upload permissions; not yet verified |
| Audit | actor + company + entity IDs | management trigger proposed; audit UI and broader event coverage outstanding |

## Migration register (order, after verifying migration history)

1. 20261209080500_company_editor_assignments.sql
2. 20261209080600_company_service_offers.sql
3. 20261209084200_company_editor_record_selection.sql
4. 20261209085000_product_editor_master_references.sql
5. 20261209143000_company_management_branding.sql (PR #212)
6. 20261209151000_company_canonical_catalogue_scope.sql (VC-021)
These are known dependencies, not an exhaustive production migration ledger. Check actual applied versions and all prerequisites; do not blindly rerun historical migrations.

## Issue register

- P0: production/staging schema mismatch; missing service, assignment, master reference resources.
- P0: staging had zero companies; CI is not authenticated end-to-end QA.
- P0: canonical product ownership/RLS migration and backward compatibility; no deploy until unresolved ownership check passes.
- P1: old registration and classification fields require explicit reconciliation; no guessed values.
- P1: admin-created companies without owner are valid directory records; verify claim/invitation, not automatic assignment.
- P1: assigned editors require explicit company/section permissions; no broad private contact access.
- P1: company_has_permission current-membership/active-company checks require role-wide regression audit.
- P1: product regulatory evidence, variants, ingredients, and master references require complete runtime tests.
- P2: branding accessibility, audit interface, PDF pagination, mobile layout and storage audit.

## Release gates

- [ ] Inventory actual production schema, applied migrations, RLS, grants, FK constraints and external integration environment.
- [ ] Backup and verify recovery procedure; capture baseline aggregate counts without exporting confidential personal data.
- [ ] Run all migrations in dependency order against a staging clone or synthetic staging database, not production.
- [ ] Verify canonical reconciliation; unresolved or conflicting rows block migration.
- [ ] Create synthetic company A (owner), company B (no legacy link), separate owner/editor/customer/admin and revoked member accounts.
- [ ] Registration, claim/invite, switch company, profile save/reload, private/public fields and approval.
- [ ] Create/update/delete pending product, regulatory evidence, master references, inquiries, services and editorial review.
- [ ] Cross-company and revoked-member denial, anonymous projection, audit events, no approval bypass.
- [ ] Jobs, applicants, existing legacy links and public URLs; verify mobile and PDF.
- [ ] Exact release SHA: lint, typecheck, source tests, build and Vercel authenticated preview QA.
- [ ] Confirm post-migration counts, foreign keys, policy grants, logs, production deployment order and rollback approval.

## Deployment and rollback

Use a controlled release window. Capture database backup/PITR availability and old production deployment ID first. Apply only verified missing migrations after staging acceptance, verify schema and data, deploy exact tested frontend revision, smoke-test and monitor. Do not merge/deploy merely on successful CI. If verification fails, stop rollout; prefer compatible application rollback and forward database fix. Do not automatically drop populated columns/tables or restore an old database over newer writes. Any database recovery needs operator approval and tested reconciliation. Preserve canonical IDs, prior records, audit history and historical URLs.

## Evidence

PR #212 CI passed on 94eb0e4c3b188315471b1c5a3ea2d5a7065858ea; not a result for this branch.
VC-021 canonical catalogue migration: staging transaction dry run passed and rolled back before this register. No staging functional fixtures or production modifications confirmed.
All unverified gates remain open.
