import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('private per-animal timeline preserves the booking link and keeps prior clinical details separate', async ()=>{
  const db=new PGlite();
  const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const [owner,buyer,other,vet,appointment,past,late]=[1,2,3,4,5,6,7].map(id);
  const play=async person=>{
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[person]);
  };
  const link=(booking,animal)=>db.query('select public.link_my_test_checkout_animal($1,$2)',[booking,animal]);
  const options=booking=>db.query('select * from public.get_my_test_checkout_animals($1)',[booking]);
  const history=animal=>db.query('select * from public.list_my_animal_history_preview($1)',[animal]);
  const create=async species=>(await db.query("insert into public.clinical_animals(owner_id,name,species) values($1,'Luna',$2) returning id",[owner,species])).rows[0].id;
  try{
    await db.exec(`create role anon; create role authenticated; create schema auth; create schema private;
      grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.profiles(id uuid primary key, account_status text not null default 'active');
      create table public.vet_appointments(id uuid primary key, requester_id uuid not null,
        starts_at timestamptz not null, status text not null, animal_species text not null);
      create table private.vc_checkout_tests(appointment_id uuid primary key,animal_snapshot jsonb not null,hold_until timestamptz not null);
      create function private.vc_checkout_test_customer(p_id uuid) returns boolean language sql stable security definer
      set search_path='' as $$select exists(select 1 from public.profiles where id=p_id and account_status='active')$$;`);
    for(const p of [owner,buyer,other,vet]) await db.query('insert into public.profiles(id) values($1)',[p]);
    for(const p of [appointment,past,late]) await db.query("insert into public.vet_appointments values($1,$2,now()+interval '1 day','requested','goats')",[p,owner]);
    await db.query("insert into private.vc_checkout_tests values($1,jsonb_build_object('name','Luna'),now()+interval '10 minutes'),($2,jsonb_build_object('name','Luna'),now()-interval '1 minute')",[appointment,late]);
    for(const p of ['candidate-schema','animal-lifecycle-candidate','animal-checkout-history-candidate'])
      await db.exec(readFileSync('docs/clinical-addon/'+p+'.sql','utf8'));
    await play(owner);
    const goat=await create('Goat'), otherGoat=await create('Goat'), dog=await create('Dog');
    assert.equal((await options(appointment)).rows.length,2);
    await assert.rejects(link(appointment,dog),/matching animal/);
    await assert.rejects(link(late,goat),/open test hold/);
    await play(other);
    assert.equal((await options(appointment)).rows.length,0);
    await assert.rejects(link(appointment,goat),/unavailable/);
    await play(owner);
    await link(appointment,goat);
    await link(appointment,goat);
    assert.equal((await options(appointment)).rows[0].is_linked,true);
    await assert.rejects(link(appointment,otherGoat),/already has an animal/);
    await db.exec('reset role');
    await db.query("insert into public.clinical_encounters(appointment_id,animal_id,veterinarian_id,owner_id,fields) values ($1,$2,$3,$4,'{\"note\":\"fake private information\"}')",[past,goat,vet,owner]);
    await play(owner);
    const events=(await history(goat)).rows;
    assert.deepEqual(events.map(e=>e.event_type),['appointment','clinical_record']);
    assert.ok(events.every(e=>!('fields' in e)&&!('owner_id' in e)));
    assert.equal((await history(otherGoat)).rows.length,0);
    await play(vet);
    assert.equal((await history(goat)).rows.length,0);
    await play(owner);
    const transfer=(await db.query("select public.request_my_animal_transfer($1,$2,'sale') as id",[goat,buyer])).rows[0].id;
    await play(buyer);
    await db.query("select public.respond_to_my_animal_transfer($1,true)",[transfer]);
    assert.equal((await history(goat)).rows.length,0);
    await play(owner);
    assert.equal((await history(goat)).rows.length,0);
    assert.equal((await db.query('select id from public.clinical_encounters')).rows.length,1);
    await db.exec('reset role');
    await assert.rejects(db.query("update public.vet_appointments set status='scheduled' where id=$1",[appointment]),/no longer eligible/);
    await db.exec('set role anon');
    await assert.rejects(history(goat),{code:'42501'});
  }finally{await db.close();}
});
