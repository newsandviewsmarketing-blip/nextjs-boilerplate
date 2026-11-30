# VetConnect upgrade completion matrix

Audit date: 30 November 2026  
Source baseline: main `9698be37040cae2598b6bbd9a663d6f1293cc77e`; draft PR #173 head `306151b8815bbbfe820772605e0b6cbb6e508d69`. This is a source-and-record review, not authenticated staging or production acceptance.

Status rule: COMPLETE requires source plus required acceptance evidence. Code presence alone is PARTIAL.

| User-agreed area | Verified existing work | Status | Remaining work before acceptance |
|---|---|---|---|
| Appointments and consultation | Clinic availability, appointment requests and a clinic calendar exist. Consultation routes, server/provider modules and additive foundation/operations migrations exist. Consultation release status says clinic scheduling is separate and records owner-operated tele-veterinary linkage as implemented. | PARTIAL | Verify actual schema/RLS and authenticated flows; complete provider-wide conflict-safe booking, independent-vet and clinic linkage, multi-clinician assignment, shared calendar, notification delivery, and staging/browser acceptance. No production activation. |
| Job seekers | Private career workspace, CV builder, preferences, applications and matching/alert worker are represented in source. Docs record private CV handling and explicit alert consent. | PARTIAL | Verify current deployed behavior and configuration; complete candidate interest lifecycle and employer workflow, application/status acceptance, alert delivery evidence, and cross-account privacy checks. No public CV exposure. |
| Companies | Company workspace/profile, membership, products/jobs association and admin editing/status controls exist in source and migrations. PR #151/#152 and #132 record partial management work. | PARTIAL | Verify ownership, edit/publish/unpublish/archive/restore controls for each record state, company-user permissions, international profile save/reload, linked vacancy/product management, private contacts and audit behavior on authenticated staging. |
| Veterinary medicines and product catalogue | Company-linked product records, categories, product submission/editing, regulatory evidence/review and public approved-product pages exist. | PARTIAL | Confirm product/medicine data and regulatory workflow end-to-end, including company authorization, approval, search/filter, publication, archive/restore and staging security. Preserve medicines as catalogue information unless commerce is separately approved. |
| Marketplace sales | Product inquiry and save actions exist. Current source explicitly does not treat enquiries as sales. | PENDING | Design and implement seller/shop, stock/inventory, transactional orders, sales ledger, fulfillment, cancellation/refund and scoped permissions with reviewed additive schema and isolated tests. Do not enable payments or real seller privileges without separate release approval. |
| Reliable forms and recovery | Individual recovery/control fixes (#133, #135 and later work) are recorded. Parent issue #132 still requires inventory and acceptance across customer/admin forms. | PARTIAL | Complete secure owner-scoped drafts/autosave, file recovery, retry/idempotency and failed-submit diagnosis across roles and modules; test refresh, re-login, duplicate submission and cross-account denial. |
| PR #173 increment | Adds dynamic sitemap/indexing safeguards, consultation discovery link adjustment and removal of sample-product fallback. | PARTIAL | PR is draft. Current exact-head status shows Vercel success only; CI, anonymous route checks, staging and acceptance evidence are still required. This PR does not complete the workflows above. |
| Overall P0–P5 release | Relevant routes, migration families and release specifications exist. | PENDING | Finish the matrix items; run the approved 56 acceptance checks and module-specific tests in isolated staging; verify rollback and CI. No production database changes, merge or production promotion until separately authorized. |

## Evidence consulted

- `docs/UNIFIED-COMPLETION-REGISTER.md`
- `docs/ROADMAP-GAP-MATRIX.md`
- `CONSULTATION-RELEASE-STATUS.md` and `CONSULTATION-MASTER-SPEC.md`
- `docs/job-seeker-completion-blockers.md` and `docs/guest-job-applications-release-checklist.md`
- Parent tracker issue #132
- Draft PR #173 diff and exact-head commit status

Do not mark an area complete from route presence, a Vercel preview status, or merged partial PRs alone. Update this matrix only with direct source and acceptance evidence.
