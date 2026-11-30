import test from 'node:test';
import assert from 'node:assert/strict';
import {clinicalCredentialEligible,speciesForReviewedAreas} from '../lib/practice-access.ts';
const valid={roles:['veterinarian'],accountStatus:'active',profileStatus:'approved',credentialStatus:'approved',registrationNumber:'TEST',documentedDegree:true};
test('credential eligibility requires all independent gates',()=>{
 assert.equal(clinicalCredentialEligible(valid),true);
 for(const change of [{roles:['professional']},{accountStatus:'suspended'},{profileStatus:'pending'},{credentialStatus:'pending'},{registrationNumber:' '},{documentedDegree:false}]) assert.equal(clinicalCredentialEligible({...valid,...change}),false);
});
test('reviewed pet scope excludes poultry and livestock',()=>assert.deepEqual(speciesForReviewedAreas(['Pets / Companion Animals']),['Dog','Cat','Rabbit','Pet birds']));
test('unknown and nonclinical areas fail closed',()=>assert.deepEqual(speciesForReviewedAreas(['Diagnostics / Laboratory','unknown','constructor']),[]));
test('multiple reviewed areas deduplicate species',()=>assert.equal(speciesForReviewedAreas(['Dairy / Cattle','Livestock / Small Ruminants']).filter(x=>x==='Cattle').length,1));
