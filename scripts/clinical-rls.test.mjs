import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
test('candidate schema: isolated owner access and fail-closed clinical writes',async()=>{
 const db=new PGlite();
 const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
 try {
 await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to authenticated; create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; create table public.profiles(id uuid primary key); create table public.vet_appointments(id uuid primary key); insert into profiles values ('${a}'),('${b}');`);
 await db.exec(readFileSync('docs/clinical-addon/candidate-schema.sql','utf8'));
 await db.exec(`set role authenticated; set request.jwt.claim.sub='${a}'`);
 await db.query('insert into clinical_animals(owner_id,name,species) values ($1,$2,$3)',[a,'Synthetic dog','Dog']);
 await assert.rejects(db.query('insert into clinical_animals(owner_id,name,species) values ($1,$2,$3)',[b,'Other','Dog']));
 await assert.rejects(db.query('insert into clinical_animals(owner_id,name,species) values ($1,$2,$3)',[a,'Invalid','Invalid']));
 assert.equal((await db.query('select * from clinical_animals')).rows.length,1);
 await assert.rejects(db.query('update clinical_animals set name=$1',['Changed']));
 await assert.rejects(db.query('insert into clinical_species_grants values ($1,$2,$3)',[a,'Dog','approved']));
 await assert.rejects(db.query('insert into clinical_encounters default values'));
 await db.exec(`set request.jwt.claim.sub='${b}'`);
 assert.equal((await db.query('select * from clinical_animals')).rows.length,0);
 await db.exec('reset role; set role anon');
 await assert.rejects(db.query('select * from clinical_animals'));
 } finally {await db.close();}
});
