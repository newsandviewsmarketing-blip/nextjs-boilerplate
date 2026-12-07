# PR #187 consolidated acceptance register — 7 December 2026

This is a release checklist, not evidence of execution. Production OTP, SMTP, API keys, redirects and database configuration are frozen. Never run write tests against production or use real customer records in preview. Confirm isolated fixture target before authenticated E2E; if unavailable, mark blocked. Preserve approved navy/orange UI. Do not merge wholesale until authentication-related diff is reconciled with freeze.

| Area | Required test / acceptance | Status |
|---|---|---|
| Customer registration | New and existing synthetic accounts; verification, completion page, draft save, upload, refresh, submit once, pending/rejected review | Browser QA pending |
| Multi-role switching | Same identity customer/provider navigation; additional role application and approval; deny unapproved privileges | Routing regression tests added; E2E pending |
| Basic forms | Inventory every role and module; valid/invalid inputs, failed network, retries, persistence, duplicate protection | Partial implementation |
| Customer dashboard | Empty/populated states, profile edit, own appointments and records, accessible links | Browser QA pending |
| Admin verification | Approve/reject/correction/resubmit, audit and credential-specific badges | E2E pending |
| Database security | Ownership/RLS matrix, anon vs authenticated, unauthorized direct actions, storage privacy | Runtime QA pending |
| System integration | UI/API/storage/database consistency and failure recovery | Pending |
| Professional profiling | Six-step profile, PVMC separation, location, experience and public/private fields | Pending |
| Clinics | Approval, services, staff authorization, availability and booking | Pending |
| Animal management | Individual/flock/herd/aquatic record, species-specific validation, lifecycle, ownership | Pending |
| Appointments | Concurrent booking, provider-wide overlap, requester isolation, reschedule/cancel | Pending |
| Clinical/consultation | Verified provider eligibility, session access, audio/video, prescription/lab/vaccination and follow-up | Pending |
| Payment/wallet | Sandbox only: failure, success, duplicate callback, refund, receipt and reconciliation | Pending |
| Notifications | Correct recipient, secure links, failed delivery/retry, read status | Pending |
| Directories | Province/district/tehsil/city filters; anonymous approved listings only | Pending |
| Marketplace/jobs | Product inventory, cart/order/checkout, payment sandbox; jobs publish/apply/permissions | Pending |
| Responsive frontend | 320–1440px, keyboard, focus, 200% zoom, no overflow, approved design | Pending |
| Images/performance | Consented authentic assets; mobile crops; performance and visual regression | Pending |

## Automated evidence
Previous exact head 79d43097bc15d39ac639270c8a1a63a09230c960: VetConnect CI and Clinical add-on QA success. New routing tests at 2df401da9159dfd7e35752a3bc8943f01fdde975 require fresh CI. npm check runs audit, lint, test, typecheck and build. Record exact head and job results. Source assertions and unit tests do not replace authenticated browser/database acceptance.

No module should be called verified complete without dated test evidence, environment, expected/actual outcome and reviewer. No production merge or deployment is authorized by this checklist alone.
