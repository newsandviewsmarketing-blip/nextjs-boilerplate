// Pure policy for the staged consultation checkout. No payment or payout side effects.
// Rates, usage, payment status, eligibility and account balances must come from trusted server records.
const MAX_FX_AGE_MS = 72 * 60 * 60 * 1000;
const BASIS_POINTS = 10_000;
export const CALL_COST_BUFFER_BPS = 4_000;

function whole(value, name, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new RangeError('Invalid ' + name);
  }
  return value;
}

function toSafeNumber(value) {
  if (value < 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount out of range');
  return Number(value);
}

function quoteAmount(usdMicrosPerParticipantMinute, pkrPaisaPerUsd, participantSeconds, bufferBps) {
  const numerator = BigInt(usdMicrosPerParticipantMinute) * BigInt(pkrPaisaPerUsd) *
    BigInt(participantSeconds) * BigInt(BASIS_POINTS + bufferBps);
  const denominator = 60n * 1_000_000n * BigInt(BASIS_POINTS);
  return toSafeNumber((numerator + denominator - 1n) / denominator);
}

/**
 * Applies only to a confirmed USD participant-minute tariff. Other billing units need their own adapter.
 * Booking-time rate and FX source belong in the immutable quote; the 40% buffer is not a tax rate.
 */
export function quoteConsultationCall({ mode, durationMinutes, rate, fx, nowMs }) {
  if (!['audio', 'video'].includes(mode) || rate?.mode !== mode ||
      rate?.unit !== 'participant_minute' || !rate.provider || !rate.revision || !fx?.source) {
    throw new TypeError('Missing or incompatible call tariff');
  }
  whole(durationMinutes, 'slot duration', 1, 240);
  whole(nowMs, 'clock', 1);
  whole(fx.asOfMs, 'FX capture time', 1, nowMs);
  if (nowMs - fx.asOfMs > MAX_FX_AGE_MS) throw new RangeError('Exchange rate is stale');
  const pkrPaisaPerUsd = whole(fx.pkrPaisaPerUsd, 'PKR per USD', 1);
  const usdMicrosPerParticipantMinute = whole(rate.usdMicrosPerParticipantMinute, 'USD tariff', 1);
  const maxParticipantSeconds = 2 * durationMinutes * 60;
  return Object.freeze({
    mode, durationMinutes, provider: rate.provider, tariffRevision: rate.revision, currency: 'PKR',
    fxSource: fx.source, fxAsOfMs: fx.asOfMs, pkrPaisaPerUsd, usdMicrosPerParticipantMinute,
    bufferBps: CALL_COST_BUFFER_BPS, maxParticipantSeconds,
    maxCallCostPaisa: quoteAmount(usdMicrosPerParticipantMinute, pkrPaisaPerUsd,
      maxParticipantSeconds, CALL_COST_BUFFER_BPS),
  });
}

export function verifiedCallCost(quote, { participantSeconds, bothJoined, evidenceVerified, fullyCoveredByProvider }) {
  if (evidenceVerified !== true) throw new Error('Usage needs reconciliation');
  whole(participantSeconds, 'participant seconds', 0, quote.maxParticipantSeconds);
  if (bothJoined !== true || fullyCoveredByProvider === true) return 0;
  return quoteAmount(quote.usdMicrosPerParticipantMinute, quote.pkrPaisaPerUsd,
    participantSeconds, quote.bufferBps);
}

// An appointment selects exactly one funding method. Never silently switch on low balance.
export function planDoctorCallFunding({ method, callCostPaisa, doctorFeePaisa, availablePrepaidPaisa }) {
  whole(callCostPaisa, 'call cost');
  whole(doctorFeePaisa, 'doctor fee');
  whole(availablePrepaidPaisa, 'available prepaid');
  switch (method) {
    case 'prepaid':
      if (availablePrepaidPaisa < callCostPaisa) throw new Error('Prepaid top-up required');
      return { doctorFeePaisa, prepaidDebitPaisa: callCostPaisa, earningsDebitPaisa: 0 };
    case 'earnings':
      if (doctorFeePaisa < callCostPaisa) throw new Error('Insufficient earnings for this call');
      return { doctorFeePaisa, prepaidDebitPaisa: 0, earningsDebitPaisa: callCostPaisa };
    default:
      throw new TypeError('Select one call funding method');
  }
}

// Settled earnings only. Prepaid credits and rewards are intentionally not inputs to this formula.
export function withdrawableDoctorEarnings({ settledEarningsPaisa, pendingWithdrawalsPaisa,
  disputeHoldPaisa, minimumReservePaisa }) {
  const balance = BigInt(whole(settledEarningsPaisa, 'settled earnings')) -
    BigInt(whole(pendingWithdrawalsPaisa, 'pending withdrawals')) -
    BigInt(whole(disputeHoldPaisa, 'dispute hold')) -
    BigInt(whole(minimumReservePaisa, 'minimum reserve'));
  return toSafeNumber(balance > 0n ? balance : 0n);
}

/** Current state from the server, not a client request. Used before the doctor can confirm a held slot. */
export function canConfirmConsultation({ nowMs, holdExpiresAtMs, identity, patient, approvedOffer, payment }) {
  if (!Number.isSafeInteger(nowMs) || nowMs < 1 || !Number.isSafeInteger(holdExpiresAtMs) ||
      holdExpiresAtMs <= nowMs || !identity?.id || identity.active !== true || identity.contactVerified !== true ||
      !patient?.id || patient.ownerId !== identity.id || patient.active !== true || !patient.species ||
      !approvedOffer?.id || !approvedOffer.revision || !approvedOffer.sector || !approvedOffer.orderId ||
      approvedOffer.bookingEnabled !== true || approvedOffer.pvmcVerified !== true ||
      approvedOffer.species !== patient.species || approvedOffer.sector !== patient.sector ||
      (approvedOffer.restrictedCityId != null && identity.cityId !== approvedOffer.restrictedCityId)) return false;
  const due = approvedOffer.customerDuePaisa;
  if (!Number.isSafeInteger(due) || due < 0 || payment?.orderId !== approvedOffer.orderId ||
      payment.offerId !== approvedOffer.id || payment.offerRevision !== approvedOffer.revision || payment.currency !== 'PKR' ||
      payment.amountPaisa !== due || payment.serverReconciled !== true) return false;
  return due > 0 ? payment.status === 'verified' :
    payment.status === 'verified' || payment.status === 'promotion_approved';
}
