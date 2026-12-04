# Appointment platform benchmark and Vet‑Connect pricing model
4 Dec 2026 · Draft #178 · Examples only; no fee or payment has been enabled.

> **Superseded for launch (4 Dec):** [Inclusive price decision](./vetconnect-inclusive-price-decision.md). The customer pays the advertised total, e.g., PKR 1,000, not PKR 1,150. The examples and calculator below are historical comparison tools, not live policy and not approved for checkout. The provider settlement rule and funding are open.

## Which parts to adopt

| Public model | Verified observation | Vet‑Connect choice |
| --- | --- | --- |
| [oladoc Pakistan payment terms](https://oladoc.com/payments-terms-and-conditions) | The provider sets consultation fees and they are shown before booking. Its FAQ says online payment for appointments carries no additional online-payment charge. Terms separate refund and loyalty credit. | Copy price visibility, payment reconciliation and distinct balances. Do not infer oladoc's private provider economics or copy a short expiry / wallet-only refund policy. |
| [Sehat Kahani](https://sehatkahani.com/) and [Sehat Online booking](https://sehatonline.pk/sehat-book-appointment/?doctor=720) | Sehat Kahani offers pay-as-you-go and subscription options. The separate Sehat Online service discloses price before confirmation and its public booking form describes review before confirmation. | Start with pay-as-you-go; use manual verification first with a clear pending state. Do not infer an unpublished commission or assume the two services are the same. |
| [Vetster (Canada terms)](https://vetster.com/en-ca/legal/terms) | The customer-facing Vetster service fee pays for technology, processing and support, separately from the veterinary appointment. | Closest model for our unit economics: display the veterinarian's fee and a separate Vet‑Connect fee with one total and one merchant receipt. It is a comparison, not proof of an equivalent local contract. |
| [Zocdoc](https://www.zocdoc.com/about/newpricing/) and [Practo](https://help.practo.com/practo/practo-faq/) | Zocdoc says patient booking is free and describes a provider-side new-patient model; Practo describes sending online consultation fees to doctors after a platform fee deduction. | Do not adopt provider deductions for the current pilot. Future optional clinic subscriptions or sponsor support are separate commercial options, with voluntary terms and transparent funding. |

## Best starting model

Keep discovery and registration free. Keep the doctor's agreed consultation fee intact. Add one plainly named Vet‑Connect fee paid by the customer, with any legally required taxes identified correctly. The customer chooses based on the complete total before holding a slot. Publish and freeze the agreed quote and price version; report the same split on the Vet‑Connect receipt and doctor statement. No surprise convenience charge at payment and no separate charge to the doctor for the same platform costs. Replace or review any old doctor-debit assumptions for the current consultation pilot. Use original design and code rather than copying competitor assets.

My initial pricing test: compare a modest fixed fee by mode against a transparent, capped percentage. **Prefer a fixed fee by mode for the pilot** once actual costs are known: an audio/video call generally does not become more expensive simply because the vet quoted a higher fee. Audit 10%, 15%, and 20% as comparison points, not committed customer rates. Consider the lower-cost manual/physical workflow, and a clearly disclosed video premium if required by actual usage; avoid adding video costs to a physical-only visit. Early free connectivity is an explicitly budgeted promotion, not funded by customer deposits or an unpaid deduction from doctors.

## Example, not a tariff

For a doctor fee of PKR 1,000, assume a purely illustrative gateway cost of 2.5% of the customer cash charged, a PKR 47 video cost and PKR 15 operating cost; no fixed gateway charge, separate tax or dispute reserve assumed here. Replace all assumptions with verified rates and invoices before launch. In this illustration the minimum retained contribution is PKR 25 before enabling an offer.

| Vet‑Connect fee | Customer pays before rewards | Doctor payable | Contribution before new reward | If a PKR 25 new reward is reserved |
| --- | --- | --- | --- | --- |
| PKR 100 (10%) | PKR 1,100 | PKR 1,000 | PKR 10.50 | Would be −PKR 14.50; do not offer |
| PKR 150 (15%) | PKR 1,150 | PKR 1,000 | PKR 59.25 | PKR 34.25 remains; passes illustrative floor |
| PKR 200 (20%) | PKR 1,200 | PKR 1,000 | PKR 108.00 | PKR 83.00 remains; passes illustrative floor |

The illustrative reward reserve is not cash issued and is independent of the customer refund or doctor payable. Count gateway processing even on the pass-through portion it is charged on. Maintain the seven-month rewards period and cohort cap separately. Do not promise a fee band below costs unless the approved marketing budget fully funds it; keep already issued credits and valid promises under their original terms.

## Code and next gate

`lib/vetconnect-booking-price.mjs` calculates a versioned quote and unit contribution with integer paisa: fixed or capped percentage; separate doctor fee, platform fee, tax, applied credit and customer total; manual vs gateway costs; no online-video cost on physical appointments. It never creates a payment, reward or payout. The cost model accepts verified terms from the caller and deliberately has no price defaults, merchant keys or remittance/tax formula. The caller must reconcile processor taxes/fixed fees and approved reserves, then atomically generate the locked quote, finance review, receipt and ledger allocations from existing booking records. Eligibility from this calculator is a cost guard, not proof a customer is entitled to a reward. The current synthetic screen/SQL is unchanged.

Before wiring a real checkout: Finance verifies actual payment, call, notification and support costs by mode and a minimum margin, then selects a fee; staging tests cover exact quoted total, no provider deduction, manual verification, signed gateway events, refunds and cash versus rewards. Measure conversion, completed repeat bookings, and actual contribution by mode before scaling. Monitor public pricing/booking/payment/refund changes; never treat market movement as approval to change live fees.
