# Vet‑Connect: online consultations, call credits and settlement

Status: proposed architecture for Draft #178. This document does not enable payments, deduct balances, send notifications, or activate a call provider. Exact prices, caps and finance policies require approval.

## What already exists

The reviewed online offer flow in `supabase/migrations/20261203184800_reviewed_vet_service_appointments.sql` checks the approved vet, species, offer revision, fee and available time. It records a PKR fee and offer snapshot; a vet currently confirms a request to mark it scheduled. It does not hold an unpaid checkout slot, verify money, entitle a user to join a room, or settle the doctor. The new flow should be behind flags, apply to new reviewed online offers only, and leave existing appointments and in-person routes unchanged. Keep PVMC and species eligibility checks at booking, confirmation and room access.

## Customer and doctor workflow

| Step | Customer | Veterinarian / Vet‑Connect |
| --- | --- | --- |
| Choose | Pick Audio or Video and a Pakistan-time slot; see duration, full PKR price, and any credit before accepting. | Publish available modes and slots against reviewed services. A change to price or mode requires a fresh offer revision, not a change to a prior booking. |
| Reserve | Receive a short provisional hold with an expiry and visible status. | Use the same per-vet locking/overlap rule as existing scheduled appointments; include unexpired holds and block overlapping time across modes. |
| Pay | Eligible promotional credits cover eligible charges. Otherwise pay the stated amount in advance via hosted checkout, or privately upload a transfer slip and reference. | The slip is evidence only. Finance reconciles the actual deposit (amount, reference, payer and booking); a gateway payment uses verified provider events. No successful label or join access from an upload or browser redirect. Issue a Vet‑Connect receipt only after verification. |
| Confirm | See either payment pending, doctor confirmation pending, or confirmed. | Confirm only after payment is verified or the approved promotion covers it, and the doctor accepts. If the hold expires before proof clears, never silently rebook: offer a new slot with consent or return the verified payment. The vet sees booking/payment status, not bank slip or payment credentials. |
| Join | Open the appointment page from dashboard, email or opted-in WhatsApp; sign in to join inside the allotted window. | Generate short-lived, participant-specific access to a private in-app room. Do not expose direct phone numbers, send reusable room credentials, or record/transcribe by default. Use audio-only fallback. |
| Settle | See receipt, completion or refund. | Show gross fee, agreed platform charge and net payable separately. Record adjustments, refund and payout history. Close settlement after service completion, subject to disputes. |

## Three separate balances

1. **Promotional call credits** are capped and non-cash, with explicit eligibility and expiry. Start with verified doctors and opt-in pilot users. My proposed pilot: one 10-minute introductory in-app audio call per eligible customer, only with doctors who opt in. A free platform tier does not automatically waive a doctor's clinical fee. Do not add surprise charges if the allowance runs out, a call overruns, or video falls back to audio.
2. **PKR payments and doctor earnings** are tracked in a server-only, append-only ledger in minor units. For V1, recommend taking the agreed platform charge from doctor earnings after a completed paid consultation, not charging both sides twice. An optional doctor prepaid **platform-usage** plan is a separate later choice: the vet expressly opts in and funds it through an approved payment partner; reserve the disclosed usage amount before a paid call, settle on the eligible event, and release it if not used. Do not quietly turn client advances into doctor credit or enable a cash-holding wallet without payment-partner and compliance review.
3. **Reward points** are separate from both cash and free minutes. If introduced, show the agreed earning and redemption rules up front (e.g., a future platform-fee discount). Grant only once on eligible settled activity; reverse on refund. No cash value, withdrawal, or transfer by default. Do not automatically convert a doctor's payable earnings to points.

## Proposed backend records and controls

- `consultation_checkout`: appointment/offer revision, immutable booking-time quote broken down by promo, customer due and platform charge, currency, mode, state, start/end, hold expiry. Server determines totals. Serialize hold/confirm operations with existing booking path.
- `consultation_payment_attempts` and `consultation_payment_evidence`: provider/reference IDs, amount and reconciliation state; hashed uniqueness where appropriate; slips in private storage with access limited to uploader and authorized finance reviewers; no bank evidence in notification payload, reports for ordinary staff, or call records. Reviewer reason, audit and retention policy required.
- `consultation_call_sessions` and `consultation_call_events`: booking ID, authorized actor IDs, provider session and event IDs, authenticated join/leave timestamps and duration; deduplicate provider events, tolerate retries and out-of-order events. Billable usage is bounded by both parties' actual overlap/approved rule, not the number of button clicks. Missing or conflicting events require reconciliation, not an automatic charge.
- `consultation_ledger_entries`: immutable debit/credit references to payment, usage, payout, reward and refund events; unique settlement by appointment/event; reverse by compensating entries. Avoid balance races through transactional reservations. Use signed provider webhooks, verify references and amount, show settlement history, and block unsupported state changes server-side.
- Notification outbox keyed by booking, event, recipient and channel. Email and dashboard first; WhatsApp only with opt-in, approved templates and confirmed costs. Send pending/confirmed/rescheduled/cancelled/reminder messages containing the date/time and authenticated booking link; no clinical notes, slips, or call token. Channel failures retry independently and never roll back booking.
- A failed connection, vet no-show or unresolved usage discrepancy must not settle as a completed call. Start with reschedule/refund review. Publish customer cancellation, no-show, refund, and settlement rules before going live.

## Rollout and acceptance

1. **Staging, no actual charges**: implement with fake money and synthetic user fixtures. Test concurrent slot holds, time expiry and late payment, forged/duplicate slips and events, confirmation gates, direct-link authorization, call reconnects/no-shows, reversal, and independent notification retries. Prove mobile mic/camera and audio fallback on desktop and phone. No hard dependency on paid provider credentials for tests.
2. **Free limited pilot, after staging and approval**: dashboard + transactional email; Daily in-app audio/video candidate with app-enforced cap and cutoff, monitoring and no automatic paid upgrade. Daily lists 10,000 free participant-minutes/month: a 10-minute two-person call uses 20. Resend lists 100 free emails/day and 3,000/month; check existing mail configuration before adding it. Verify Meta test messaging separately; do not assume automatic WhatsApp reminders stay free.
3. **Paid pilot, after commercial approval**: verified advance payment and receipts first. Test failed/reversed/cancelled transactions, late bank transfers, duplicate webhooks and exact single settlement with approved test credentials. Add doctor deductions and rewards only under explicit terms, with separate flags from customer payment and room access. No account debit or payout until the fee, timing and refund policy are approved.

Provider references: [Daily pricing](https://www.daily.co/pricing/video-sdk/), [Resend pricing](https://resend.com/pricing), [Meta WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/).
