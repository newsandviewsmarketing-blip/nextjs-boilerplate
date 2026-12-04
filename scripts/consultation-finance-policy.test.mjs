import assert from 'node:assert/strict';
import test from 'node:test';
import { quoteConsultationCall, verifiedCallCost, planDoctorCallFunding,
  withdrawableDoctorEarnings, canConfirmConsultation } from '../lib/consultation-finance-policy.mjs';

const nowMs = Date.parse('2026-12-04T00:40:00Z');
const fx = { source: 'ECAP example', asOfMs: nowMs - 8 * 3600000, pkrPaisaPerUsd: 27860 };
const rate = { provider: 'Example provider', revision: 'example-v1', unit: 'participant_minute',
  mode: 'audio', usdMicrosPerParticipantMinute: 990 };
const quote = extra => quoteConsultationCall({ mode: 'audio', durationMinutes: 15, rate, fx, nowMs, ...extra });

test('quotes two people, separate media rates, and the same 40% buffer', () => {
  assert.equal(quote().maxCallCostPaisa, 1159);
  assert.equal(quote({ mode: 'video', rate: { ...rate, mode: 'video', usdMicrosPerParticipantMinute: 4000 } }).maxCallCostPaisa, 4681);
  assert.equal(quote({ mode: 'video', rate: { ...rate, mode: 'video', usdMicrosPerParticipantMinute: 6000 } }).maxCallCostPaisa, 7021);
  assert.ok(Object.isFrozen(quote()));
});

test('does not guess billing units, media rates, or stale/future FX', () => {
  assert.throws(() => quote({ mode: 'video' }), /tariff/);
  assert.throws(() => quote({ rate: { ...rate, unit: 'room_minute' } }), /tariff/);
  assert.throws(() => quote({ nowMs: nowMs + 72 * 3600000 }), /stale/);
  assert.throws(() => quote({ fx: { ...fx, asOfMs: nowMs + 1 } }), /capture time/);
});

test('charges verified usage only within the displayed cap', () => {
  const input = { participantSeconds: 1200, bothJoined: true, evidenceVerified: true };
  assert.equal(verifiedCallCost(quote(), input), 773);
  assert.equal(verifiedCallCost(quote(), { ...input, fullyCoveredByProvider: true }), 0);
  assert.equal(verifiedCallCost(quote(), { ...input, bothJoined: false }), 0);
  assert.throws(() => verifiedCallCost(quote(), { ...input, evidenceVerified: false }), /reconciliation/);
  assert.throws(() => verifiedCallCost(quote(), { ...input, participantSeconds: 1801 }), /participant/);
});

test('resolves exactly one funding source and never silently switches', () => {
  const amounts = { callCostPaisa: 1159, doctorFeePaisa: 200000, availablePrepaidPaisa: 2000 };
  assert.deepEqual(planDoctorCallFunding({ method: 'prepaid', ...amounts }),
    { doctorFeePaisa: 200000, prepaidDebitPaisa: 1159, earningsDebitPaisa: 0 });
  assert.deepEqual(planDoctorCallFunding({ method: 'earnings', ...amounts }),
    { doctorFeePaisa: 200000, prepaidDebitPaisa: 0, earningsDebitPaisa: 1159 });
  assert.throws(() => planDoctorCallFunding({ method: 'prepaid', ...amounts, availablePrepaidPaisa: 0 }), /top-up/);
  assert.throws(() => planDoctorCallFunding({ method: 'earnings', ...amounts, doctorFeePaisa: 0 }), /earnings/);
});

test('withdrawal excludes all reserves, never drops below zero, and excludes prepaid and points', () => {
  const request = { settledEarningsPaisa: 2000000, pendingWithdrawalsPaisa: 200000,
    disputeHoldPaisa: 100000, minimumReservePaisa: 200000, prepaidPaisa: 9999999, points: 9999 };
  assert.equal(withdrawableDoctorEarnings(request), 1500000);
  assert.equal(withdrawableDoctorEarnings({ ...request, settledEarningsPaisa: 150000 }), 0);
});

const identity = { id: 'customer-a', active: true, contactVerified: true, cityId: 'faisalabad' };
const patient = { id: 'pet-a', ownerId: identity.id, active: true, sector: 'pets', species: 'cat' };
const approvedOffer = { id: 'offer-a', revision: 'offer-v1', orderId: 'booking-a', sector: 'pets', species: 'cat',
  bookingEnabled: true, pvmcVerified: true, customerDuePaisa: 200000 };
const payment = { status: 'verified', serverReconciled: true, orderId: 'booking-a', offerId: approvedOffer.id,
  offerRevision: approvedOffer.revision, currency: 'PKR', amountPaisa: approvedOffer.customerDuePaisa };
const booking = { nowMs, holdExpiresAtMs: nowMs + 60000, identity, patient, approvedOffer, payment };

test('doctor can confirm only after verified payment for this hold and owned patient profile', () => {
  assert.equal(canConfirmConsultation(booking), true);
  assert.equal(canConfirmConsultation({ ...booking, payment: { ...payment, status: 'slip_uploaded' } }), false);
  assert.equal(canConfirmConsultation({ ...booking, payment: { ...payment, offerRevision: 'older' } }), false);
  assert.equal(canConfirmConsultation({ ...booking, payment: { ...payment, orderId: 'another' } }), false);
  assert.equal(canConfirmConsultation({ ...booking, payment: { ...payment, amountPaisa: 100 } }), false);
  assert.equal(canConfirmConsultation({ ...booking, holdExpiresAtMs: nowMs }), false);
  assert.equal(canConfirmConsultation({ ...booking, identity: { ...identity, contactVerified: false } }), false);
  assert.equal(canConfirmConsultation({ ...booking, patient: { ...patient, ownerId: 'other' } }), false);
});
test('matches sector/species, limits city only for local offers, and checks active credentials', () => {
  assert.equal(canConfirmConsultation({ ...booking, patient: { ...patient, sector: 'livestock' } }), false);
  assert.equal(canConfirmConsultation({ ...booking, patient: { ...patient, species: 'dog' } }), false);
  assert.equal(canConfirmConsultation({ ...booking, approvedOffer: { ...approvedOffer, pvmcVerified: false } }), false);
  assert.equal(canConfirmConsultation({ ...booking, approvedOffer: { ...approvedOffer, restrictedCityId: 'lahore' } }), false);
  assert.equal(canConfirmConsultation({ ...booking, approvedOffer: { ...approvedOffer, restrictedCityId: 'faisalabad' } }), true);
});
test('free promotions can never satisfy a nonzero fee', () => {
  const promo = { ...payment, status: 'promotion_approved', amountPaisa: 0 };
  assert.equal(canConfirmConsultation({ ...booking, payment: promo }), false);
  assert.equal(canConfirmConsultation({ ...booking, payment: promo,
    approvedOffer: { ...approvedOffer, customerDuePaisa: 0 } }), true);
});
