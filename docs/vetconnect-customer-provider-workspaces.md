# VetConnect: one sign-in, two workspaces
6 December 2026 · PR #187 · Review build only

## What the Android screenshots established
The signed-in customer form rendered on a Vercel hostname. A single-choice category picker covered most of the screen, the combined species/service datalist opened the keyboard, and the page offered two buttons without an explicit order. The first form mentioned CNIC while the signed-in customer form requested only a profile photo and said identity documents were not required. The screenshot does not prove that Save, upload, or administrator submission succeeded, or identify the exact commit of that Preview.

## A to Z
| Step | Customer: find or receive services | Provider: offer services |
| --- | --- | --- |
| Entry and identity | Find care or services → basic profile → one email code → customer setup. | Offer services → veterinarian, clinic, allied professional, company or laboratory → same identity with role-specific application. Careers is a separate pathway, not a service-provider badge. |
| First setup | Show only customer details, then the profile photo and review required by current policy. Lightweight choices do not replace saving the real animal. | Request only category-relevant evidence. A verified email is not provider approval or a PVMC credential. Existing reviews stay as they are. |
| Workspace | Open Customer workspace from My VetConnect without changing email or role. Find a Vet and records of requests made as a customer. | Use existing provider tools and permission checks. A veterinarian's personal appointments remain in the customer view, not as patient requests. |
| Animals and availability | Add an animal, herd, flock or aquatic unit later in My Animals. Select the specific animal when booking; filter by eligible species and location. | Publish services and hours with validated credentials and approved species/clinic relationships. |
| Booking and payment | One reference for request, status, authorized cancellation or time change, and payment/receipt when applicable. | See only assigned/permitted requests, approve or decline or review a time change. Prevent overlap in the database; keep the old slot until a new one is confirmed. |
| Care and follow-up | Open private clinical notes, prescriptions, lab results and reminders for the relevant animal only. | Authorized clinician records the visit, with the clinician's identity and date, and schedules follow-up. No clinical attachments in ordinary email. |
| Return and privacy | Resume the same record on a second device; notifications land on the correct workspace. | Workspace navigation is not authorization. Changing views never changes primary role, approval status, provider credentials, or data visibility rules. |

## Included in this branch
- Two purpose-based entry points; existing direct registration URLs still work. Careers stays separately reachable.
- Real tappable quick suggestions plus an optional text field, instead of the keyboard-first datalist. Current customer profile and evidence policy is unchanged; misleading CNIC copy was removed.
- Same-account customer workspace, with an owner-filtered appointments list and calendar; provider tools stay separate. Existing cancel RPC and database permissions are retained. The workspace does not self-add provider privileges, register a second identity, or activate the clinical pilot.

## Signed-in acceptance still required
1. Android and desktop: login once by OTP; open the final page, choose a quick option without the keyboard, save, refresh, select a fictional photo and submit once. Verify pending/rejected/approved cases.
2. Sign in as one eligible synthetic veterinarian. Switch to customer view and back with the same ID; the customer list/calendar must include only their own outgoing requests, never their patients' bookings. A second unrelated account cannot see or cancel them. Verify the existing provider view and reviews still work.
3. No claim yet that an ordinary customer can apply for and gain a verified provider workspace without a separate registration flow. That path must attach a separate reviewed application to the same account.
4. Clinical register, animal-to-booking linkage, reschedule request/approval within one booking ID, payment, and scheduled email need separate end-to-end acceptance, using staging and test inboxes only. Verify Preview uses the isolated database before using any fixture accounts.

## Customer home and staging boundary
Active customer-only accounts now open the Customer workspace by default. Profile settings remain available. A new or correction-requested customer resumes completion, and a submitted pending customer sees application status. Existing providers continue to enter their provider workspace and can switch to the customer view without changing roles. The summary count and calendar use the signed-in requester identity. The two new routing tests cover the default and review routing.

The QA branch uses branch-specific Preview Supabase settings for the dedicated staging project; this change does not alter Production settings. Do not use a real customer account or identity document in the Preview. Before release, verify the rebuilt branch targets staging and complete signed-in acceptance with synthetic accounts. A passing build or a mocked OTP/upload is not verified email delivery or hosted database acceptance.
