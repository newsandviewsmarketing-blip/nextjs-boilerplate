# Animal register and clinical history rollout
4 Dec 2026 · Draft #178 · Synthetic preview only; no customer records migrated.

## First working slice

The existing clinical pilot is the owner of the animal register. The new, isolated `docs/clinical-addon/animal-lifecycle-candidate.sql` is applied after the existing candidate schema for tests; it is not an automatic production migration. The mobile-friendly private list loads 25 records per page, with species, breed, optional exact/estimated birth date and individual lifecycle. Archive keeps the record and can be restored; record death keeps history by default and removes normal lifecycle changes pending reviewed correction. No physical act is requested or recorded by that button. Hard deletion of medical history is not offered. Outstanding transfers are canceled if the animal is archived or marked deceased.

Sale or transfer is a two-party change of ownership. The current owner enters the recipient's account code explicitly; the intended active recipient accepts, declines, or lets the request expire. An outside user cannot browse requests, and no transfer changes old medical records or automatically shares them. Preserve old records with the owner/account and care team from that episode under the applicable access agreement. New owner inherits only the animal registration fields contained in the transfer; access to any prior eligible clinical summary needs a separate explicit workflow. The old owner no longer sees the current profile after acceptance. Neither marketplace payment, sale proceeds nor export occurs in this flow.

To test the UI, require `VETCONNECT_CLINICAL_PILOT=true` and `VETCONNECT_ANIMAL_LIFECYCLE=1` on isolated Preview/development only; configure synthetic role accounts and apply both candidate scripts to isolated DB. On other environments leave the flags unset. Existing clinic/patient records and bookings are unchanged. This preview does not alter actual animal or clinical data.

## Next slices, in order

| Slice | Rules and evidence |
| --- | --- |
| Private animal card and photo | Add per-animal page, switcher and optional JPEG/PNG controlled storage, private bucket, access-checked short-lived view, reject excessive size/bad content and strip metadata; keep thumbnails and data off public surfaces. Future types can use species/breed and herd/flock templates without creating duplicate people. |
| Appointment → animal | Link the same canonical animal ID to a new reviewed booking after proving ownership, active lifecycle, scope and an exact species. Keep booking-time owner/animal context even if transfer happens later. Current synthetic checkout records remain separate until reviewed mapping; do not implicitly link an older appointment to a different animal. |
| Clinical visits and prescriptions | Permit only the treating, verified veterinarian with exact species permission and a valid appointment/clinic relation to write a structured encounter. Owner only sees the correct saved visit. Issue prescriptions with signed provider identity, date and original immutable record; use versioned amendments/revocations, not overwrite. Private download; no automatic prescribing or instructions, no financial/admin override into treatment. |
| Vaccination, labs and records | Distinguish owner-reported entries from veterinarian-verified interventions; preserve documented dose/event metadata and attachments as supplied by authorized clinicians. Add lab results, treatment and vaccination history per animal. Clinician sets reminders; deliver only to owners who opted in. No expiry for archived/deceased records merely because a fee or reward expires. |
| Transfer summary and retention | Only a separately approved, consented minimum health summary may follow the animal. Never attach former owner identity, receipts, address or raw notes by default. Clinical staff and new owner need separately tested authorization. Offer a reviewed process for corrections and lawful deletion requests, not a destructive dashboard shortcut. |

Database tests exercise 25 animals, optional date validation, no direct lifecycle bypass or hard deletion, two-party transfer, expiration, actor and owner isolation, and preservation of historical encounter access. They do not validate browser behavior, storage, encounter authorship, real prescriptions or hosted staging.

## Commercial boundary

10% of the all-inclusive customer amount is selected **for the draft pilot**, pending published provider acceptance, lawful accounting/tax basis, costs and hosted tests. On PKR 1,000, the pure calculator produces PKR 100 Vet‑Connect / PKR 900 doctor with no customer add-on; refusal/no approved contract remains blocked for that split. It does not post a ledger entry, debit a wallet, or start a withdrawal. Basic personal records must not be made contingent on a new prescription or a customer surrendering privacy. Future doctor/clinic paid tools can fund the platform only under a separate published agreement.
