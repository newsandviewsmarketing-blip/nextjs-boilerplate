# Final authenticated workspace acceptance tests (all OPEN until executed)

Use separate synthetic accounts, controlled test mailboxes and a staging-only preview. Test mobile and desktop. Record exact commit and actual result for each row.

| ID | Actor | Acceptance test | Status |
|---|---|---|---|
| C01 | Customer | New registration, OTP, one profile, correct dashboard, sign out/in, mobile, no registration loop | OPEN |
| C02 | Customer | Edit contact/location/type, add two animals, reload and verify same owner/IDs | OPEN |
| C03 | Customer | Select vet, species, available date/time, request appointment; choose saved animal and confirm association | OPEN |
| V01 | Veterinarian | Register with PVMC and evidence; pending-number draft, correction after OTP, valid institutional data, no practice rights until approval | OPEN |
| V02 | Admin | Review vet, approve permitted species/service scopes and publish only approved public profile | OPEN |
| V03 | Veterinarian | Manage service fees/duration and schedule; validate availability and exceptions | OPEN |
| A01 | Vet + customer | Booking confirmation, rejection/cancel, reschedule, notification outbox; repeated requests and concurrent bookings do not duplicate | OPEN |
| A02 | Vet + customer | Consultation session and payment/receipt flow in configured test mode only; no real charge without separate approval | OPEN |
| A03 | Vet + customer | Clinical pilot authorization, animal records, encounter and approved follow-up only if explicitly configured; check private scope | OPEN |
| CO01 | Company owner | Registration, OTP, approve application, company identity distinct from personal account; correct workspace after login | OPEN |
| CO02 | Company owner | Edit profile, classification, official contact, logo, management; save/reload, branding and internal/public PDF | OPEN |
| CO03 | Owner/admin/editor | Assign scoped draft, review, publish; former and unauthorized users denied; services available | OPEN |
| P01 | Company | Create product, master references, pack fields, regulatory evidence and approval; edit/reload same IDs | OPEN |
| P02 | Company | Save private count, change revision, stale edit fails; second company/customer cannot read/write; inquiry leaves count unchanged | OPEN |
| P03 | Customer | View approved product, submit inquiry and quantity; company sees correct product/company and can respond | OPEN |
| PR01 | Professional | Registration, education, experience, skills, private/public profile, CV export and edit/reload without data loss | OPEN |
| R01 | Admin | Verify logs, all role boundaries, no private fields in public pages, no duplicate IDs; verify mobile | OPEN |
| R02 | Release operator | All CI, database preflight, staging browser tests, backup and rollback rehearsal | OPEN |
