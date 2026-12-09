# VC-020 — Canonical identity ownership and workspace synchronization

## Verified current architecture (read-only production audit, 2026-12-09)
One Supabase database with relational master records, not a database per dashboard.
- profiles: personal account identity; authentication identity links by UUID.
- companies: canonical organization record; company_members connects user and company UUIDs.
- company_profile_content: organization presentation and business classification; private contacts are separately protected.
- company_profiles, company_roles, company_sectors: legacy company records still used by compatibility routes; preserve until verified migration.
- veterinarian_profiles: veterinary credentials and specialty; professional_profiles: professional identity and career information, both linked by user_id.
- career_cv_profiles: CV data, job_applications: applications; not duplicate accounts.
- laboratories and clinics: independent facility IDs, owner relationships and private operational data.
- clinic_customers: clinical customer records; no independent universal visitor master table was found in this limited audit. Anonymous visitors should not automatically become personal accounts.

## Findings
33 accounts, 6 canonical companies, 2 legacy company profiles; 1 canonical company has a legacy pointer, 1 legacy profile has no canonical pointer match. No difference in name, public email, city, description or business type in the single linked pair tested. Do not infer the unlinked profile's identity or merge automatically. 14 veterinarian profiles, 26 professional profiles, 1 career CV profile, 0 laboratories, 1 clinic customer record. One vet/professional years-of-experience mismatch; no city discrepancies in compared linked rows. Counts are snapshots, not unique people totals.
The legacy account editor updated company_profiles, deactivated roles and deleted/reinserted sectors independently of the canonical company editor. The canonical editor already uses transactional save_company_profile_supplement for common canonical and legacy fields; business classification lives in company_profile_content. Public_company_directory reads companies; public_companies still reads legacy. No automatic bidirectional synchronization trigger exists on those core company tables.

## Implemented in this release
Remove duplicate company fields and legacy company writes from personal account settings. Personal location comes from profiles, never company address. No company logo on personal identity card. Account dashboard links to authorized company workspace by company UUID. Company editor uses canonical identity and presentation fields, with no legacy fallback on saved core fields; legacy roles/registration remain classification prefill only. Retain existing company save RPC, membership checks, approval and historical evidence. No database data deletion or migration in this release.

## Required follow-up, not implemented
Review unmatched legacy company identity with admin; no automatic merge. Inventory every remaining write path including registration, admin, public directory and API policies before deprecating legacy writes. Make public compatibility views project verified canonical records without weakening existing publication/account-state filters. Separate all remaining professional/veterinary shared fields by semantics and implement transaction or projection, not bidirectional overwrite; check one experience discrepancy manually. Move laboratory editing into selected facility workspace before removing the old role form. Keep user versus facility geography/contact distinct; don't infer missing personal identity from company records. Verify customer, job-seeker and anonymous visitor semantics and role memberships. Audit existing profile names manually. Align pending company services/assignments/master reference production migrations independently. Test cross-role login, multi-company selection, save/retry, public privacy, mobile/laptop and historical record preservation before release.
