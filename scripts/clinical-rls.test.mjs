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

test('owner workspace supports 25 animals, archive, deceased and consented transfer without leaking prior history',async()=>{
 const db=new PGlite();
 const a='00000000-0000-4000-8000-000000000011', b='00000000-0000-4000-8000-000000000012',
   stranger='00000000-0000-4000-8000-000000000013', appointment='00000000-0000-4000-8000-000000000014';
 const login=async id=>{
   await db.exec('reset role; set role authenticated');
   await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
 };
 const animals=()=>db.query('select id,name,lifecycle,owner_id,birth_date from clinical_animals order by name limit 25');
 const requests=()=>db.query('select * from public.list_my_pending_animal_transfers()');
 const respond=(id,accept)=>db.query('select public.respond_to_my_animal_transfer($1,$2)',[id,accept]);
 const state=(id,next)=>db.query('select public.set_my_animal_lifecycle($1,$2)',[id,next]);
 try{
   await db.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to authenticated;
     create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
     create table public.profiles(id uuid primary key,account_status text default 'active');
     create table public.vet_appointments(id uuid primary key);
     insert into profiles(id) values ('${a}'),('${b}'),('${stranger}'); insert into vet_appointments values ('${appointment}');`);
   await db.exec(readFileSync('docs/clinical-addon/candidate-schema.sql','utf8'));
   await db.exec(readFileSync('docs/clinical-addon/animal-lifecycle-candidate.sql','utf8'));
   await login(a);
   await db.query("insert into clinical_animals(owner_id,name,species,birth_date) select $1,'Animal '||i,'Dog',current_date-100 from generate_series(1,25) i",[a]);
   assert.equal((await animals()).rows.length,25);
   await assert.rejects(db.query("insert into clinical_animals(owner_id,name,species,birth_date) values ($1,'Future','Dog',current_date+1)",[a]),{code:'23514'});
   await assert.rejects(db.query("insert into clinical_animals(owner_id,name,species,lifecycle) values ($1,'Invalid','Dog','archived')",[a]),{code:'42501'});
   const ids=(await animals()).rows.map(r=>r.id);
   await state(ids[1],'archived');
   await state(ids[1],'active');
   await state(ids[2],'deceased');
   await assert.rejects(state(ids[2],'active'),/retained/);
   await assert.rejects(db.query("delete from clinical_animals where id=$1",[ids[2]]),{code:'42501'});
   await db.exec('reset role');
   await db.query("insert into clinical_encounters(appointment_id,animal_id,veterinarian_id,owner_id,fields) values ($1,$2,$3,$4,'{\"note\":\"old private record\"}')",[appointment,ids[0],stranger,a]);
   await login(a);
   const request=async id=>(await db.query("select public.request_my_animal_transfer($1,$2,'sale') as id",[id,b])).rows[0].id;
   const id=await request(ids[0]);
   assert.equal((await requests()).rows[0].direction,'outgoing');
   await assert.rejects(request(ids[0]),/pending/);
   await assert.rejects(respond(id,true),/not available/);
   await login(stranger);
   assert.equal((await requests()).rows.length,0);
   await assert.rejects(respond(id,true),/not available/);
   await login(b);
   assert.equal((await animals()).rows.length,0);
   assert.equal((await requests()).rows[0].direction,'incoming');
   await respond(id,true);
   assert.equal((await animals()).rows[0].id,ids[0]);
   assert.equal((await db.query("select * from clinical_encounters")).rows.length,0,"historical encounter does not follow ownership automatically");
   await assert.rejects(respond(id,true),/not available/);
   await login(a);
   assert.equal((await animals()).rows.length,24);
   assert.equal((await db.query("select * from clinical_encounters")).rows.length,1);
   const canceled=await request(ids[3]);
   await state(ids[3],'archived');
   await login(b);
   await assert.rejects(respond(canceled,true),/not available/);
   await login(a);
   const expired=await request(ids[4]);
   await db.exec("reset role");
   await db.query("update private.clinical_animal_transfers set expires_at=now()-interval '1 minute' where id=$1",[expired]);
   await login(b);
   await assert.rejects(respond(expired,true),/not available/);
   await login(a);
   assert.notEqual(await request(ids[4]),expired,"expired request does not permanently block a new transfer");
 } finally { await db.close(); }
});

test('customer forms migration keeps existing animals and scopes location and booking linkage to the owner', async () => {
  const db = new PGlite();
  const owner = '00000000-0000-4000-8000-000000000071';
  const other = '00000000-0000-4000-8000-000000000072';
  const animal = '00000000-0000-4000-8000-000000000073';
  const request = '00000000-0000-4000-8000-000000000074';
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create function public.is_account_active() returns boolean language sql as $$select auth.uid() is not null$$;
      create table public.profiles(id uuid primary key);
      insert into public.profiles values ('${owner}'), ('${other}');
      create table public.product_inquiries(id uuid primary key);
      create table public.vet_appointments(id uuid primary key, requester_id uuid, animal_species text);
      create function public.request_veterinarian_appointment(uuid,uuid,date,time,text,text,text,text,text,text)
        returns uuid language sql as $$
          insert into public.vet_appointments values ($2, auth.uid(), $9)
          on conflict (id) do update set id = excluded.id returning id
        $$;
    `);
    await db.exec(readFileSync('docs/clinical-addon/candidate-schema.sql', 'utf8'));
    await db.query("insert into clinical_animals(id, owner_id, name, species) values ($1,$2,'Existing dog','Dog')", [animal, owner]);
    await db.exec(readFileSync('supabase/migrations/20261207122500_customer_location_and_animals.sql', 'utf8'));
    await db.exec(`set role authenticated; set request.jwt.claim.sub = '${owner}'`);
    assert.equal((await db.query('select id from clinical_animals')).rows[0].id, animal);
    await db.query('insert into customer_locations values ($1,31.4,73.1)', [owner]);
    await assert.rejects(db.query('insert into customer_locations values ($1,31.4,73.1)', [other]));
    const book = () => db.query(`
      select public.request_veterinarian_appointment_for_animal(
        $1,$2,current_date,'12:00','online','Test','test@example.test',null,$3,'Checkup'
      )
    `, [other, request, animal]);
    await book();
    await book();
    await db.exec(`set request.jwt.claim.sub = '${other}'`);
    assert.deepEqual((await db.query('select * from customer_locations')).rows, []);
    await assert.rejects(book(), /Choose an animal from your own account/);
    await db.exec('reset role');
    assert.equal((await db.query('select customer_animal_id from vet_appointments')).rows[0].customer_animal_id, animal);
  } finally {
    await db.close();
  }
});
