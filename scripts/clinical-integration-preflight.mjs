import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
assert.equal(process.versions.node.split('.')[0], '22', 'Use Node 22 as required by repository');
const p=JSON.parse(readFileSync('package.json','utf8'));
const l=JSON.parse(readFileSync('package-lock.json','utf8'));
for(const group of ['dependencies','devDependencies']) {
 const a=p[group]??{}, b=l.packages?.['']?.[group]??{};
 assert.deepEqual(Object.entries(a).sort(),Object.entries(b).sort(),`Lockfile mismatch: ${group}`);
}
for(const script of ['lint','typecheck','build','audit','test']) assert.ok(p.scripts?.[script],`Missing script ${script}`);
for(const file of ['lib/supabase/server.ts','app/dashboard/clinical/page.tsx','app/dashboard/clinical/actions.ts','docs/clinical-addon/candidate-schema.sql','scripts/clinical-rls.test.mjs']) assert.ok(existsSync(file),`Missing ${file}`);
assert.notEqual(process.env.VETCONNECT_CLINICAL_PILOT,'true','QA runner must not enable clinical pilot');
console.log('Node, lockfile declarations, required integration files and pilot gate passed. No database connection attempted.');
