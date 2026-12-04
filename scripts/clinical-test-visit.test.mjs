import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('only authorized treating test veterinarian publishes a private immutable visit and recorded vaccination',async()=>{
  const db=new PGlite();
  const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const [owner,buyer,other,vet,appointment,animal]=[11,12,13,14,15,16].map(id);
  const play=async person=>{
    await db.exec('reset role; set role authenticated');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[person]);
  };
  const work=()=>db.query('select * from public.list_my_test_visit_work()');
  const publish=(note='Synthetic visit',label='Fictional record',date='2026-11-01')=>db.query(
    'select public.publish_my_test_visit($1,$2,$3,$4::date) as id',[appointment,note,label,date]);
  const see=r=>db.query('select * from public.get_my_test_visit_record($1)',[r]);
  try{
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create schema private;
      grant usage on schema auth to authenticated;
      create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table public.profiles(id uuid primary key, account_status text not null default 'active');
      create table public.vet_appointments(id uuid primary key, requester_id uuid not null, veterinarian_user_id uuid not null,
        starts_at timestamptz not null, status text not null, animal_species text not null);
      create table private.vc_checkout_tests(appointment_id uuid primary key,animal_snapshot jsonb not null,
        hold_until timestamptz not null,confirmed_at timestamptz);
      create table private.fixture_credentials(id uuid primary key);
      create function private.vc_checkout_test_customer(p_id uuid) returns boolean language sql stable security definer
      set search_path='' as $$select exists(select 1 from public.profiles where id=p_id and account_status='active')$$;
      create function private.veterinarian_has_active_credential(p_id uuid) returns boolean language sql stable security definer
      set search_path='' as $$select exists(select 1 from private.fixture_credentials where id=p_id)$$;`);
    for(const p of [owner,buyer,other,vet]) await db.query('insert into public.profiles(id) values($1)',[p]);
    await db.query("insert into private.fixture_credentials values($1),($2)",[vet,other]);
    await db.query("insert into public.vet_appointments values($1,$2,$3,now()-interval '1 day','scheduled','goats')",[appointment,owner,vet]);
    for(const p of ['candidate-schema','animal-lifecycle-candidate','animal-checkout-history-candidate','clinical-test-visit-candidate'])
      await db.exec(readFileSync('docs/clinical-addon/'+p+'.sql','utf8'));
    await db.query("insert into public.clinical_animals(id,owner_id,name,species) values($1,$2,'Luna','Goat')",[animal,owner]);
    await db.query("insert into private.vc_checkout_tests values($1,jsonb_build_object('name','Luna'),now()-interval '1 day',null)",[appointment]);
    await db.query("insert into private.clinical_test_checkout_animals(appointment_id,animal_id,owner_at_booking) values($1,$2,$3)",[appointment,animal,owner]);
    await play(owner);
    await assert.rejects(publish(),/Authorized test veterinarian/);
    await play(other);
    await assert.rejects(publish(),/Visit not available/);
    await play(vet);
    assert.equal((await work()).rows.length,0);
    await assert.rejects(publish(),/Confirmed synthetic/);
    await db.exec('reset role');
    await db.query("update private.vc_checkout_tests set confirmed_at=now() where appointment_id=$1",[appointment]);
    await db.query("insert into public.clinical_species_grants values($1,'Dog','approved')",[vet]);
    await play(vet);
    assert.equal((await work()).rows.length,0);
    await assert.rejects(publish(),/Exact approved species/);
    await db.exec('reset role');
    await db.query("insert into public.clinical_species_grants values($1,'Goat','approved')",[vet]);
    await play(vet);
    assert.equal((await work()).rows[0].appointment_id,appointment);
    await assert.rejects(publish('note',null,'2026-11-01'),/Invalid visit/);
    await assert.rejects(publish('note','Fictional record','2099-01-01'),/Invalid visit/);
    await assert.rejects(db.query("insert into public.clinical_encounters default values"),{code:'42501'});
    const record=(await publish()).rows[0].id;
    assert.equal((await publish()).rows[0].id,record);
    await assert.rejects(publish('Retrospective overwrite'),/immutable/);
    assert.equal((await work()).rows[0].published_id,record);
    await play(owner);
    assert.equal((await see(record)).rows[0].summary,'Synthetic visit');
    assert.equal((await see(record)).rows[0].vaccination_label,'Fictional record');
    assert.ok((await db.query('select * from public.list_my_animal_history_preview($1)',[animal])).rows.some(e=>e.event_type==='published_test_visit'));
    const transfer=(await db.query("select public.request_my_animal_transfer($1,$2,'sale') as id",[animal,buyer])).rows[0].id;
    await play(other);
    assert.equal((await see(record)).rows.length,0);
    await play(buyer);
    await db.query("select public.respond_to_my_animal_transfer($1,true)",[transfer]);
    assert.equal((await see(record)).rows.length,0);
    await play(owner);
    assert.equal((await see(record)).rows.length,1);
    await play(vet);
    assert.equal((await work()).rows.length,0);
    await assert.rejects(publish(),/no longer eligible/);
    await db.exec('reset role');
    await db.query('delete from private.fixture_credentials where id=$1',[vet]);
    await play(vet);
    assert.equal((await see(record)).rows.length,0);
    await assert.rejects(publish(),/Authorized test veterinarian/);
    await db.exec('reset role; set role anon');
    await assert.rejects(see(record),{code:'42501'});
  }finally{await db.close();}
});
