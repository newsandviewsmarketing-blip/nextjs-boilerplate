# Vet‑Connect #178: isolated staging rollout

See the [backend table and security map](./vetconnect-backend-table-map-and-staging-gates.md) for the latest staging inventory and clinical cross-layer rehearsal.

**Connected staging is not a usable baseline for #178.** Read-only metadata showed core profiles, professional education and clinics, but no registration-completion chain, clinic appointment requests, consultation/appointments, or #178 practice tables. Its seven migration records use remapped staging versions. Production also has a different history and lacks key consultation/appointment objects. Do not replay by timestamp or change remote migration history.

## Before touching any shared database

1. Pin the final draft PR SHA and obtain a reviewed schema-only baseline for a new isolated staging database. Use synthetic accounts and sample companies, clinic and services. Never clone customer data or point testing at live.
2. Compare schemas, foreign keys, view projections, write permissions, RLS policies, private document storage and triggers. Match migration objects, not only names and stamps. There is no checked-in local Supabase configuration; use disposable scratch if Docker/Postgres access is available. The in-memory PGlite tests validate targeted SQL, not hosted Auth/Storage or all deployed dependencies.
3. Reconcile prerequisites in groups, verify each before moving on: existing Phase 1/2/3 foundations; Phase 4 permissions; professional/company/workspace records; clinics, membership, scheduling, archive and public directory compatibility; registration evidence/completion/details; consultation foundation + operations; 20261129194728 appointment engine. Then rehearse the PR's 183000 intent, 183100 catalogue, 183200 drafts, 183300 public affiliations, 184600 nonclinical exception and 184800 reviewed service scope/booking migrations. This is a dependency guide, not a command to replay the production history.
4. Run the metadata-only preflight in `supabase/preflight/20261203_pr178_staging_readiness.sql`, and assert role grants and safe visibility with actual browser sessions before selecting real public data. Resolve the clinic listings issue from draft PR #176 separately before a clinic launch.

## Acceptance sequence

- **Registration and career:** one verified user across student/professional/veterinary contexts. Registration education supplies private CV defaults; existing edited CV and academic records stay unchanged.
- **Service draft:** two devices simulate offline save and concurrent edit. Only the owner can access a draft; a stale write cannot overwrite a newer revision; there is no auto-publish.
- **Public profiles:** separate credential and profile badges; an exception exposes only approved nonclinical profile; doctor/clinic link only if the affiliation is active and public and both listings are eligible. Clinic contact, hours, and doctor's duty are separate values even when inherited.
- **Reviewed online booking:** a regulatory reviewer approves each offered service and species. An exact online offer only then becomes requestable. Snapshot service, species, PKR price and mode in the same transaction. Test wrong vet or animal, stale fee, inactive account, opt-out, changed/revoked review, occupied time and idempotent retry. Existing generic requests and historic visits are not converted. This is not a new payment or video-call service.
- **Not in this booking slice:** home/farm travel fees, quote acceptance, partner transport and clinic-specific price/duty inheritance. Keep them outside the reviewed online offer until distinct location, scope, concurrency and quote rules pass. Listed fees in those modes remain informational. Public clinic affiliation does not itself grant access to a private record, a clinical booking, or availability.
- **Release gates:** exact CI and dependency audit, staging phone/desktop and keyboard/screen-reader testing, positive/negative RLS, notification receipt, rollback rehearsal, then explicit production approval. No automatic promotion from a green build.


## Rehearsal evidence

In a disposable local PGlite database, the expanded `scripts/vet-appointment-engine.test.mjs` executes the repository's registration submit/review functions and actual practice, catalogue, private-draft and booking migrations on synthetic fixture relations. It demonstrates: incomplete evidence denied; complete evidence submitted; ordinary account cannot review; review does not grant PVMC; per-user draft read and revision-conflict protection; authenticated provider creates a service without supplying its generated ID; service remains unbookable before scope approval; reviewer approves one species; customer requests; provider confirms the unchanged reviewed fee. The test supplies dummy credential-review state as a fixture condition. It does not exercise real Supabase Auth, Storage, user uploads, mobile browsing, or production migration history.

The connected staging preflight found seven of seven checked prerequisites missing (registration completion/details, clinic requests, consultation preferences, appointments, service drafts and service scope reviews). No changes were made to the connected databases. Next action is a reviewed fresh schema-only staging baseline, then actual Auth/Storage and browser QA with synthetic roles.
