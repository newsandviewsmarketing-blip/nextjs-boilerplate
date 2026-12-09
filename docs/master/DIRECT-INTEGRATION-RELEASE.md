# Direct GitHub integration release candidate — VC-MASTER-013-A

## Reconciliation
Base main: 52a9a084b7e60f5fec046dd449ca5193e118a057. PR #217. Source: VetConnect_Enterprise_013A_Verification_Email_Consolidated.zip. Functional source, tests, templates, migrations and preflights were restored using Git tree commits, with base blob checks and intended output blob checks for each transferred file. No third-party source import. Original local branch and unpushed commit were not accessed. No main merge, production deployment or database write.

The archive's historical logs, binary master plan and workbook are retained in the prior supplied package, not copied to this branch. Documentation is adapted for the direct GitHub workflow. The existing generated RELEASE-MANIFEST.json is not a certificate for the new head; regenerate from the exact accepted tree with npm run release:manifest.

## P0 release blockers
- Reconcile ledger against actual schema, including earlier customer/animal and company/security migrations. Both environments previously lacked the animal/location, inventory, separate customer preferences and current-membership guard. Production also lacked company service offers. Confirm current state read-only before deployment. Do not blindly rerun all migrations.
- Install reviewed migrations on isolated staging first; versions 20261209170000, 20261209180000 and 20261209200000 are included. Inventory depends on canonical company/product IDs and current membership guard. Pause/drain legacy notification workers before changing queue claims. Test compatible rollback and confirm backups/restore.
- Full CI and authenticated browser acceptance for customer, veterinarian, professional, student/career, company, owner/editor/admin/former-member and clinic booking. Actual credentials and clinic/service scope must be independently verified. No new grant by primary_role or customer preferences.

## Verification and notification configuration
Supabase Auth is the sole verification provider. Existing signInWithOtp, verifyOtp, signup and resetPasswordForEmail paths are preserved, with shared safe callback handling. Resend does not create new accounts. Signup and magic-link templates use the existing Token; recovery uses ConfirmationURL. The templates are not installed automatically. Export current settings securely, keep confirmations enabled, review exact HTTPS allowlisted callback, verify controlled staging mailbox and OTP length, and retain working provider/rollback configuration. No real test email was sent.
Application registration notices use verified current Auth recipient, active profile and provider idempotency key; provider acceptance is not actual delivery. Outbound application emails are disabled outside production. Validate server-only Resend variables and sender, SPF/DKIM/DMARC, logs and controlled provider sandbox. Never put credentials in GitHub or chat. Direct registration notices still need durable retry/outbox and webhook reconciliation. Actual SMTP and notification delivery remain open.

## P1/P2 completion register
- Inventory: private stock count, version and append-only count history included; warehouse, movements, reservations and branch-level ledger open.
- Company: preserve canonical ownership, regulatory review and services/editor assignments; actual admin/owner/editor and PDF E2E pending.
- Career: existing jobs/CV/outboxes preserved, stale acknowledgement and provider acceptance safeguards included; live delivery and matching opt-in QA pending.
- Enterprise admin: role counts and CSV filtering/security updated; unified approvals, error monitoring and permissions E2E pending.
- Accounts: sandbox gateway, invoices, receipts, settlements and accounting reconciliation open.
- SEO: sitemap and expiry fixes included; Search Console, social previews, public-only advertising governance and Core Web Vitals pending.
- Education, diagnostics and Vets Guide: preserve foundations, remaining enrolment/certificate, released-report and publication workflows not closed.
- Design: customer responsive/focus refinements included; actual desktop/mobile visual QA pending.
- Backup/recovery: verified DB and storage backup, retention, isolated restore and approved recovery drill required.

## Acceptance gates
Use Node 22 and locked install. Exact-head CI must pass repository audit, lint, tests, typecheck, build and dependency audit. Run release:gate. Run both preflights and all rollback-only SQL QA scripts in isolated staging after migrations. Prior local candidate passed 247 tests with 12 dependency-blocked suites and 326 syntax checks; prior 53 staging SQL assertions were historical rollback tests, not fresh verification for this head. Test registration email, resend, recovery, duplicate submission, authorized record sharing, cross-company denial, booking overlap, notification retries and mobile workflows using synthetic fixtures. Obtain product, DBA/security, clinical, UX and QA release sign-off. No claim of error-free production or completed P0/P1/P2.
