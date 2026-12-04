// Draft-only pricing policy. No default fee, payment, tax calculation or side effects.
const BASIS=10_000n;
const PKR25=2_500n;

function nonnegative(value,label) {
  if(!Number.isSafeInteger(value)||value<0) throw new RangeError("Invalid "+label);
  return BigInt(value);
}
function bps(value,label) {
  const rate=nonnegative(value,label);
  if(rate>BASIS) throw new RangeError("Invalid "+label);
  return rate;
}
function ratioCeiling(amount,rate) {
  return (amount*rate+BASIS-1n)/BASIS;
}
function asNumber(value) {
  if(value>BigInt(Number.MAX_SAFE_INTEGER)||value<BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError("Amount exceeds safe currency range");
  }
  return Number(value);
}

/** Use only versioned, trusted terms and costs. All amounts in paisa. */
export function estimateVetConnectBooking({
  mode, doctorFeePaisa, customerTaxPaisa, terms, channel,
  callCostPaisa, operationCostPaisa, reserveCostPaisa,
  appliedPromoPaisa=0, promoBudgetRemainingPaisa=0,
}) {
  if(!["physical","audio","video"].includes(mode)||typeof terms?.revision!=="string"||!terms.revision.trim()) {
    throw new TypeError("A valid mode and pricing revision are required");
  }
  const doctor=nonnegative(doctorFeePaisa,"doctor fee");
  if(doctor===0n) throw new RangeError("This estimator is for paid consultations");
  const customerTax=nonnegative(customerTaxPaisa,"customer tax");
  const call=nonnegative(callCostPaisa,"call cost");
  const operations=nonnegative(operationCostPaisa,"operations cost");
  const reserves=nonnegative(reserveCostPaisa,"dispute reserve");
  if(mode==="physical"&&call!==0n) throw new RangeError("Physical visit cannot include online call costs");
  const floor=nonnegative(terms.minimumContributionPaisa,"minimum retained contribution");
  let serviceFee;
  if(terms.feeKind==="fixed") {
    serviceFee=nonnegative(terms.feePaisa,"platform fee");
  } else if(terms.feeKind==="percentage") {
    serviceFee=ratioCeiling(doctor,bps(terms.feeBps,"platform fee rate"));
    if(terms.maximumFeePaisa!==undefined) {
      const max=nonnegative(terms.maximumFeePaisa,"maximum platform fee");
      if(serviceFee>max) serviceFee=max;
    }
  } else throw new TypeError("Specify fixed or percentage pricing explicitly");
  const promo=nonnegative(appliedPromoPaisa,"promotional credit");
  if(promo>serviceFee) throw new RangeError("Credit cannot discount doctor fee or tax");
  const gross=doctor+serviceFee+customerTax;
  const due=gross-promo;
  let processing;
  if(channel?.kind==="manual") {
    processing=nonnegative(channel.measuredCostPaisa,"bank handling cost");
  } else if(channel?.kind==="gateway") {
    processing=ratioCeiling(due,bps(channel.feeBps,"gateway fee rate"))
      +nonnegative(channel.fixedCostPaisa,"gateway fixed cost");
  } else throw new TypeError("Select manual or gateway payment costs");
  const totalCost=processing+call+operations+reserves;
  const contribution=serviceFee-promo-totalCost;
  const budget=nonnegative(promoBudgetRemainingPaisa,"promotion budget");
  // No implied earn event from this estimate. Actual award requires settled qualifying booking,
  // verified customer eligibility and an atomic reservation against the campaign cap.
  const canBudgetReward=promo===0n && budget>=PKR25 && contribution>=floor+PKR25;
  return Object.freeze({
    currency:"PKR", mode, revision:terms.revision,
    doctorFeePaisa:asNumber(doctor), vetConnectFeePaisa:asNumber(serviceFee),
    customerTaxPaisa:asNumber(customerTax), appliedPromoPaisa:asNumber(promo),
    grossPaisa:asNumber(gross), customerDuePaisa:asNumber(due),
    doctorPayablePaisa:asNumber(doctor), processingCostPaisa:asNumber(processing),
    directCostsPaisa:asNumber(totalCost), contributionPaisa:asNumber(contribution),
    coversMinimum:contribution>=floor, canBudgetNewReward:canBudgetReward,
    contributionAfterNewRewardPaisa:asNumber(contribution-(canBudgetReward?PKR25:0n)),
  });
}

// Inclusive pilot split selected for staging only. This is not a checkout default.
// Invoke in a settlement adapter only after explicit provider terms and quote acceptance.
export const PILOT_INCLUSIVE_PLATFORM_BPS=1000;
export function estimateInclusivePilotSettlement({ customerTotalPaisa, providerTermsAccepted }) {
  if(providerTermsAccepted!==true) throw new Error("Provider must accept the inclusive rate");
  const total=nonnegative(customerTotalPaisa,"customer total");
  if(total===0n) throw new RangeError("Paid booking required");
  // Round platform share down: never over-collect the selected 10% even by one paisa.
  const platform=(total*BigInt(PILOT_INCLUSIVE_PLATFORM_BPS))/BASIS;
  return Object.freeze({
    currency:"PKR", platformRateBps:PILOT_INCLUSIVE_PLATFORM_BPS, customerTotalPaisa:asNumber(total),
    platformSharePaisa:asNumber(platform), doctorPayablePaisa:asNumber(total-platform),
  });
}
