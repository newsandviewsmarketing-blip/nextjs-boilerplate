# Vet‑Connect technical addendum — unified profiles, verification and controlled data

## Decisions for this package

1. One authenticated identity is the source of name, photo, city and contact. Student/candidate, professional and veterinarian are contexts, not separate logins. Clinic is a separate organisation/branch, joined to people through approved memberships. A vet may keep a professional profile without an active clinical listing.
2. A Vet‑Connect Verified badge means platform profile review only. PVMC Certified requires a valid recorded number plus independently approved evidence. Checking a box, selecting a title, appointing a Super Admin, or receiving a profile exception never creates a PVMC credential or a clinical permission.
3. A non-clinical exception is explicitly scoped to an active user's professional listing with public-profile consent, a narrow Super Admin or explicitly granted permission, reason/evidence reference, timestamps, and revocation/audit. No Find a Vet listing, prescribing, treatment, surgery, clinic clinical assignment, or clinical booking is enabled by this exception. Do not expose internal reasons or identity documents. Direct and inherited permission checks must deny ordinary staff; no self-approval.
4. The platform should guide a new provider through the applicable steps and save a draft without publishing. The setup target is about 30 minutes for a straightforward profile, not a countdown or a submission deadline. Appointment slot lengths are separate settings.

## What is already shared and what is still split

- Existing auth UID links profiles, roles, veterinarian record, professional profile, and candidate/student track. Vet-to-professional bootstrap uses the same user ID. Education, qualifications, credentials and experience exist, but some registration data is stored as private form details and the veterinary qualifications summary rather than the same structured professional education rows.
- Reconcile that split by writing education/experience once through an owner-protected, idempotent workflow with stable record IDs, provenance, structured institution/campus reference and distinct graduation/enrolment dates. Do not merge two different degrees simply because titles match. For existing records, first generate a read-only mapping report, then review ambiguous entries. Retain original value and public URL until an approved migration.
- The existing Career / CV builder should read the shared, allowed fields and selected structured records. Let the applicant preview the CV before downloading or attaching it to a job application. Keep private files and unshared registration evidence out. A submitted job application retains the CV version the applicant chose.
- Clinic owner, responsible vet, associated doctors and professional staff are distinct. Link many-to-many; a person may belong to several locations. Confirm/revoke each membership and scope individually. Use existing clinic hours/address as an optional source, or store a doctor's own duty hours for that relationship. Never show private home address or a personal number by default.

## Five layers and the forms that use them

1. Context: Student, Professional, Veterinarian, Clinic/facility or other supported organisation.
2. Major sector: Pets, Poultry, Dairy, Livestock, Aquaculture/Fisheries, Agriculture/Farm Services and approved additions.
3. Dependent subcategory: production type, animal/species, then optional breed/strain or specialist category where applicable. Allow relevant multi-selection, e.g. Pets dogs/cats and a separate Livestock goats offering; Layer/Broiler/Breeder are production types, not breeds.
4. Service: link a canonical service ID plus reviewed service details. Examples are ultrasound, farm visit, flock consultancy, nutrition review and laboratory referral. Separate professional expertise from bookable treatment.
5. Facility: attach optional location/branch, on-site or mobile equipment/resources, home/farm coverage or referral partner; e.g. imaging equipment, onsite lab or field vehicle. A facility listing is not proof of clinical competency. Keep Add service and Add facility as separate, repeatable controls.

Show only relevant choices. Initial select is searchable. Use accessible checkboxes for multi-select. Display values each user can choose with IDs/codes saved, not the typed search phrase. Selected parent IDs control allowed children. “Other” opens one bounded input below that specific field; save as a draft suggestion, not as a new official option. If an active, scope-correct canonical label or reviewed unambiguous alias matches, preselect/display the official row; allow the person to inspect the match. If ambiguous, present likely options by institution/campus or ask a reviewer. Never auto-merge two institutions from a guessed acronym.

## Canonical data and download

Reuse master_data_items, category/parent/code, and master_data_suggestions. Extend the existing registry rather than create a second master database. Normalize Unicode, whitespace and case for matching; retain spelling, punctuation and public label of the canonical source. UAF and UVAS Lahore are distinct; UVAS Jhang is distinct where campus matters. Accept approved aliases only in their scoped context. “UF” and “UAS” alone are not reliable identifiers. Approved aliases bind to the target ID; do not silently rename historic education or identity rows.

A master-data reviewer needs four suggestion decisions: use existing ID, approve a new canonical option, request clarification, or reject. Record chosen ID, original submitted text, reviewer and reason. Enforce scoped uniqueness in the database after a duplicate inventory and avoid rewriting old records automatically. Expose allowed options to forms via the active registry and add Admin download by category or source reference. Export only IDs, codes, labels, parent and status; never include registrations, contacts or private verification evidence.

## Offering, connectivity, and prices

Use one offering identity with service, sector/species, delivery mode and by-location variants. Offer Online, Clinic, Home and Farm/Field separately as relevant, not all by default. Each enabled mode can have PKR fixed price, free, or quote; duration; public contact/online request option; radius or selected province/district/city; and clearly disclosed travel fee or quote. Do not collect a home address before it is needed. No charge implied by a blank price. In-clinic and home-visit rates may differ. Keep travel/transport coverage and optional on-site capability separate from clinical permissions.

At booking, snapshot selected offering, provider/branch, currency, fee/travel breakdown, slot length and verified delivery mode. Recalculate on the server from an authorized canonical offering; do not use the amount submitted by the client. Open a private meeting link only for eligible confirmed online visits. Across branches and modes use the same provider conflict guard, Pakistan time, facility schedule intersection for clinic work, provider duty hours and special closures. Current draft catalogue prices are informational, not a per-service booking-price snapshot.

## Fast profile setup and autosave

- Start with a required minimum identity/profile step, then optional CV/experience fields, then provider or clinic setup only if applicable. Show progress and return directly to the first incomplete required step. Allow Save draft and exit. Do not block saving incomplete optional sections.
- Reuse existing form persistence where it exists, but verify where it is browser-only versus server. Production-grade autosave must save authenticated owner-scoped drafts server-side, debounce updates, retain revisions, and tolerate flaky mobile connectivity. Use an idempotent revision token; handle two tabs/sessions instead of overwriting newer input.
- Display Saving, Saved with time, Offline / Retry, and Please review a newer version. Show errors next to input and in an accessible summary. No password, OTP, credential file, private address, or clinical record in an unprotected browser cache. Review/submit is explicit, never generated by autosave.
- Pilot the 30-minute target with synthetic accounts and simple observable measures: median completion time, validation failures and recovery after closing/reopening. No forced expiration. Check keyboard, focus, mobile main actions, text zoom and assistive technology.

## Pre-release technical checks and staged scope

Deploy no production changes from this document. In isolated staging, verify a verified clinician sees both appropriate badges; an approved exception shows only Vet‑Connect Verified with no clinical action; an ordinary officer, revoked delegate, and non-consenting profile cannot bypass; accounts with no PVMC remain able to add a non-clinical profile, make a CV and apply to jobs. Verify 2 separate campuses, ambiguous abbreviation, spelling/case matching, custom suggestions kept private, each payout mode and price, booking conflicts, two doctors at one clinic with inherited or separate schedules, and interruption recovery. Confirm latest source checks, role/RLS tests, mobile accessibility and dependency audit; then seek explicit production approval.

Current #178 is incremental. It has the provider forms, public credential gating, separately delegated non-clinical exception, curated institution matching, foundational reference search/export, and separate listed Home/Farm/Clinic rates in draft. A new service draft can be recovered after refresh in the same signed-in browser tab; this pilot does not save drafts across devices or publish a service. A platform-wide data backfill, CV synchronisation corrections, per-mode booking price snapshots, global server draft autosave, and conversion of every form to the shared master registry are still separate implementation and staging deliverables. Report their status separately instead of calling the draft a fully verified release.

References: [PVMC regulatory overview](https://pvmc.gov.pk/Overview), [PVMC Act and regulations](https://pvmc.gov.pk/Download), [HEC recognized campuses](https://www.hec.gov.pk/english/universities/Pages/DAIs/HEC-recognized-Campuses.aspx).

## Release preflight, company lookup and remaining booking boundary

Use the [metadata-only staging preflight](../supabase/preflight/20261203_pr178_staging_readiness.sql) first. The inspected staging project currently has shared identity, clinician/education and clinic membership tables, but not its complete registration, appointment and practice schema. Do not assume a Vercel preview can safely exercise those features or treat a missing schema as an empty directory. Reconcile migration history and test with synthetic roles in isolation; do not blindly replay migrations into the connected staging or production databases.

Approved company profiles can be searched without changing ownership. Display name, registered legal name and trade name are separate. Transliteration (for example Jadeed/Jadid) helps discover matching candidates; it never merges records or claims membership. Group membership and any new legal entity are separate administrative decisions. Adding an independent company or its branch still follows review.

The service-catalogue draft has an owner-only account sync implementation with a tab fallback. This is for a new service draft only; no other profile form receives cross-device autosave yet and the draft itself never publishes. The actual staging sync and conflict safeguards must be verified using two signed-in browser sessions.

The existing direct appointment is independent of the per-service catalogue: fees are not currently snapshotted from a chosen public catalogue row. A specific service booking stays off until there is a reviewed species/service authorization, server-side owner/availability/slot validation and an immutable approved fee snapshot. Home/farm travel calculation, partner transport, and quote acceptance are separate decisions; the listed informational price never becomes an invoice by itself.
