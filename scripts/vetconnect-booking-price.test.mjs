import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateVetConnectBooking, estimateInclusivePilotSettlement } from "../lib/vetconnect-booking-price.mjs";

const input={
  mode:"video", doctorFeePaisa:100000, customerTaxPaisa:0,
  terms:{revision:"illustration-only",feeKind:"percentage",feeBps:1500,minimumContributionPaisa:2500},
  channel:{kind:"gateway",feeBps:250,fixedCostPaisa:0},
  callCostPaisa:4700,operationCostPaisa:1500,reserveCostPaisa:0,promoBudgetRemainingPaisa:250000,
};
const quote = change => estimateVetConnectBooking({...input,...change});
const atPct = feeBps=>quote({terms:{...input.terms,feeBps}});

test("customer total and doctor payable are separate from Vet-Connect revenue",()=>{
  const q=quote();
  assert.equal(q.doctorPayablePaisa,100000);
  assert.equal(q.vetConnectFeePaisa,15000);
  assert.equal(q.customerDuePaisa,115000);
  assert.equal(q.processingCostPaisa,2875);
  assert.equal(q.contributionPaisa,5925);
  assert.equal(q.contributionAfterNewRewardPaisa,3425);
  assert.ok(q.canBudgetNewReward);
});

test("10% example cannot fund the reward at the minimum margin; 20% can",()=>{
  assert.equal(atPct(1000).contributionPaisa,1050);
  assert.equal(atPct(1000).coversMinimum,false);
  assert.equal(atPct(1000).canBudgetNewReward,false);
  assert.equal(atPct(2000).contributionAfterNewRewardPaisa,8300);
  assert.equal(atPct(2000).canBudgetNewReward,true);
});

test("accepts a fixed platform fee or a published maximum without reducing provider pay",()=>{
  assert.equal(quote({terms:{...input.terms,feeKind:"fixed",feePaisa:13000}}).customerDuePaisa,113000);
  assert.equal(quote({terms:{...input.terms,maximumFeePaisa:12000}}).vetConnectFeePaisa,12000);
  assert.equal(quote({terms:{...input.terms,maximumFeePaisa:12000}}).doctorPayablePaisa,100000);
});

test("credit reduces only platform fee; tax remains separate; no stacking",()=>{
  const q=quote({appliedPromoPaisa:2500,customerTaxPaisa:5000});
  assert.equal(q.customerDuePaisa,117500);
  assert.equal(q.doctorPayablePaisa,100000);
  assert.equal(q.customerTaxPaisa,5000);
  assert.equal(q.processingCostPaisa,2938);
  assert.equal(q.canBudgetNewReward,false);
  assert.throws(()=>quote({appliedPromoPaisa:15001}),/doctor fee or tax/);
});

test("manual costs and physical appointments do not inherit video charges",()=>{
  const q=quote({mode:"physical",callCostPaisa:0,channel:{kind:"manual",measuredCostPaisa:1200}});
  assert.equal(q.processingCostPaisa,1200);
  assert.equal(q.directCostsPaisa,2700);
  assert.throws(()=>quote({mode:"physical"}),/online call/);
});

test("campaign cap and measured costs both govern reward eligibility",()=>{
  assert.equal(quote({promoBudgetRemainingPaisa:2499}).canBudgetNewReward,false);
  assert.equal(quote({reserveCostPaisa:1000}).canBudgetNewReward,false);
  assert.equal(quote({reserveCostPaisa:900}).canBudgetNewReward,true);
});

test("no default commercial terms, unsupported funding, negative costs or floating money",()=>{
  assert.throws(()=>quote({terms:{}}),/pricing revision/);
  assert.throws(()=>quote({channel:{kind:"wallet"}}),/gateway/);
  assert.throws(()=>quote({operationCostPaisa:-1}),/operations/);
  assert.throws(()=>quote({doctorFeePaisa:0.3}),/doctor fee/);
});

test("rounds gateway and fee calculation once in integer paisa",()=>{
  const q=quote({doctorFeePaisa:101,terms:{...input.terms,feeBps:1000},channel:{kind:"gateway",feeBps:250,fixedCostPaisa:4},callCostPaisa:0,operationCostPaisa:0});
  assert.equal(q.vetConnectFeePaisa,11);
  assert.equal(q.customerDuePaisa,112);
  assert.equal(q.processingCostPaisa,7);
});

test("10% inclusive pilot never raises the customer's total",()=>{
  assert.deepEqual(estimateInclusivePilotSettlement({customerTotalPaisa:100000,providerTermsAccepted:true}),{
    currency:"PKR",platformRateBps:1000,customerTotalPaisa:100000,platformSharePaisa:10000,doctorPayablePaisa:90000,
  });
  const q=estimateInclusivePilotSettlement({customerTotalPaisa:100009,providerTermsAccepted:true});
  assert.equal(q.platformSharePaisa,10000);
  assert.equal(q.doctorPayablePaisa+q.platformSharePaisa,q.customerTotalPaisa);
});
test("no split without explicit provider acceptance",()=>{
  assert.throws(()=>estimateInclusivePilotSettlement({customerTotalPaisa:100000}),/accept/);
  assert.throws(()=>estimateInclusivePilotSettlement({customerTotalPaisa:0,providerTermsAccepted:true}),/Paid booking/);
});
