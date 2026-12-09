# VC-021 authenticated browser acceptance

Status: NOT RUN. Record preview URL, exact commit, staging project reference, tester, date, screenshot or log reference and pass/fail for every case. Do not use production accounts or data.

| Actor / workflow | Required result | Evidence / status |
|---|---|---|
| Owner | Sign in; correct company selected; save/reload profile and brand; create, edit, deactivate management; public and confidential PDF correct | Pending |
| Owner with multiple memberships | Explicit company selection; no cross-company data or writes | Pending |
| Admin | Approve company, review product/service, assign editor; audit entries created; no identity reassignment | Pending |
| Scoped product editor | Only allowed catalogue operations; cannot access private contacts or other company | Pending |
| Assigned editorial user | Draft, submit, correction and review; cannot publish or read private fields outside scope | Pending |
| Customer | Browse published company and products; submit inquiry; private management inaccessible | Pending |
| Former member | Existing session cannot access management, products, or private PDF after revocation | Pending |
| Anonymous | Published content only; opted-in fields only; confidential PDF inaccessible | Pending |
| Registration / OTP | Controlled deliverable test mailbox, verify once, complete profile, no redirect loop | Pending |
| Product and regulatory | Create/edit/delete pending, master IDs, evidence, moderation, no false save success | Pending |
| Services and assignments | Create, submit, review, correction, approved visibility; scoped access | Pending |
| Jobs and applications | Canonical ownership, authorized applicant access | Pending |
| PDF and mobile | Public/private export, logo, colour contrast, pagination, 360px mobile layout | Pending |
| Recovery | Failed form saves preserve draft; backup/rollback rehearsal; no lost records | Pending |

Release is blocked until all applicable cases pass, exact-head CI passes and schema/ledger reconciliation is signed off.
