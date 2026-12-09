import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { clinicPublicFields, clinicPublicFieldsWithServiceCities,
  isApprovedPublicClinic, loadCompatibleClinicQuery } from "../lib/public-clinic-compat.ts";

test("fallback asks the same public view for the same approved-safe projection, minus optional service cities", async()=>{
  const calls=[];
  const response=await loadCompatibleClinicQuery(async fields=>{
    calls.push(fields);
    if(calls.length===1) return { error:{code:"42703",message:"column public_clinics.other_cities does not exist"},data:null };
    return {error:null,data:[{slug:"fictional", profile_verified:true}]};
  });
  assert.deepEqual(calls,[clinicPublicFieldsWithServiceCities,clinicPublicFields]);
  assert.equal(isApprovedPublicClinic(response.data?.[0]??null),true);
  assert.doesNotMatch(clinicPublicFields,/\*|owner_id|rejection_reason|verified_by|pvmc/i);
});

test("does not retry permission, connectivity or a different missing field",async()=>{
  for(const error of [{code:"42501",message:"other_cities access denied"},{code:"42703",message:"province missing"},{code:"08006",message:"connection failure"}]){
    let calls=0;
    const result=await loadCompatibleClinicQuery(async()=>{calls++;return {error,data:null};});
    assert.equal(calls,1);
    assert.deepEqual(result.error,error);
  }
});

test("successful empty result is not a failure; draft and sample records are excluded",async()=>{
  let calls=0;
  const empty=await loadCompatibleClinicQuery(async()=>{calls++;return {error:null,data:[]};});
  assert.equal(calls,1);
  assert.deepEqual(empty,{error:null,data:[]});
  assert.equal(isApprovedPublicClinic(null),false);
  assert.equal(isApprovedPublicClinic({profile_verified:false}),false);
  assert.equal(isApprovedPublicClinic({profile_verified:true,is_sample:true}),false);
  assert.equal(isApprovedPublicClinic({profile_verified:true,is_sample:false}),true);
});

test("list and detail remain on the public view and keep the list and slug boundaries",()=>{
  const list=readFileSync(new URL("../app/clinics/page.tsx",import.meta.url),"utf8");
  const detail=readFileSync(new URL("../app/clinics/[slug]/page.tsx",import.meta.url),"utf8");
  for(const code of [list,detail]){
    assert.match(code,/\.from\("public_clinics"\)/);
    assert.doesNotMatch(code,/\.from\("clinics"\)/);
    assert.match(code,/loadCompatibleClinicQuery\(runQuery\)/);
    assert.match(code,/isApprovedPublicClinic/);
  }
  assert.match(detail,/\.eq\("slug", slug\)/);
});
