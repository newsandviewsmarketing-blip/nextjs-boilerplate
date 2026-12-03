# PR #178: veterinary service onboarding and professional visibility

One account, independent choices and approvals:
- Veterinary registration records a yes/no preference. It grants no credential, role, clinic publication, or booking right.
- Qualified veterinary professionals may separately prepare a career/profile listing. Professional publication remains independently reviewed and user-controlled. Allied professionals use the existing professional track, not veterinary booking or PVMC badges by self-declaration.
- Opt-in opens personal service details, consultation settings, weekly hours, fee and appointment tools. Public clinical discovery also requires active account, veterinary profile approval and PVMC approval. Clinic publication and clinic-level authorization are separate. Legacy approved listings should not be changed until an explicit decision is recorded.
- Opt-out removes personal Find a Vet discovery and new direct intake. Preserve the professional profile, clinic-owned work and history; do not delete or cancel bookings when the preference changes.
- Catalogue prices are informational. The existing consultation setting supplies the direct booking fee and booking confirmations remain separate. No payment collection or automatic video-room activation in this package.

## Staging acceptance before production
1. Register as a veterinary professional with No: verify OTP/review records false, service setup is closed, career profile remains editable, and no public direct listing or intake even after credential approval.
2. Register as a veterinary professional with Yes: show tools without unverified public display; review professional profile, veterinary profile and PVMC independently. Verify a verified professional may appear in both directories only according to the independent choices.
3. Verify an allied professional can create and submit a professional profile but cannot access a veterinary service workspace or write another person's settings or catalog.
4. Prepare service entries for different practice sectors, an informational exact/quote fee, an online/by-appointment schedule and an exception. Verify Pakistan time, public service card and no false availability.
5. Compare anonymous directory, detail, homepage and sitemap, managed fallback, direct slot/request API, and consultation call initiation after opt-out; verify old visits, clinical records, work at the existing clinic and public professional profile are unchanged. Toggle back on and independently repeat.
6. On phone and desktop, complete registration and dashboard work using keyboard, screen reader, visible focus and zoom. Confirm status and errors announced, no hidden controls block a task.
7. Run migration/staging QA with synthetic roles, verify exact-head lint, types, tests, build and dependency audit, then ask for production approval. Never run the appointment/practice schema changes against the live database just to test them.

## Step-by-step screen rules
Show preference first. If Yes, let the veterinarian continue to Services and prices, then Availability and appointments. If No, do not render either step even for a direct URL. Preserve the independent professional-profile link. In the catalogue, choose sector before specialty; show custom specialty only for Other and an amount only for exact price. Validate the sector/specialty relationship at save time and in the database. Test Pets → Surgery, Poultry → Nutrition, Aquaculture → applicable specialties, and a custom Other value. Check that changing sector clears an inapplicable old specialty. Reuse these interaction rules across later modules rather than exposing every field at once.
