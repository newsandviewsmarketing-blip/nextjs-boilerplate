import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

test("clinic confirmations reserve provider time atomically and release it on closure", async () => {
  const db = new PGlite();
  const migration = (name) => readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8");
  const vet = "00000000-0000-4000-8000-000000000001";
  const vetTwo = "00000000-0000-4000-8000-000000000004";
  const incompleteVet = "00000000-0000-4000-8000-000000000005";
  const customer = "00000000-0000-4000-8000-000000000002";
  const other = "00000000-0000-4000-8000-000000000003";
  const clinicA = "00000000-0000-4000-8000-000000000011";
  const clinicB = "00000000-0000-4000-8000-000000000012";
  const service = "00000000-0000-4000-8000-000000000021";
  const requestA = "00000000-0000-4000-8000-000000000031";
  const requestB = "00000000-0000-4000-8000-000000000032";
  const requestC = "00000000-0000-4000-8000-000000000033";
  const idempotency = "00000000-0000-4000-8000-000000000041";
  const orphanAppointment = "00000000-0000-4000-8000-000000000051";
  const existingCall = "00000000-0000-4000-8000-000000000052";
  const futureDate = async () => (await db.query("select (current_date + 2)::text as d")).rows[0].d;
  const login = async (id) => {
    await db.exec("reset role; set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  };

  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create function auth.role() returns text language sql stable as $$
        select current_setting('request.jwt.claim.role',true)
      $$;
      create table auth.users(id uuid primary key,email text);
      create table public.profiles(id uuid primary key,full_name text,city text,province text,district text,tehsil text,account_status text not null default 'active');
      create type public.approval_status as enum ('pending','approved','rejected');
      create table public.veterinarian_profiles(user_id uuid primary key,qualifications text,specialization text,years_experience integer,city text,services text[],image_url text,veterinary_sector text,province text,district text,tehsil text,pvmc_number text,verification_status public.approval_status,pvmc_verification_status text);
      create table public.registration_profile_details(user_id uuid primary key,category_details jsonb not null);
      create table public.managed_people(id uuid primary key,full_name text,qualifications text,specialization text,years_experience integer,city text,services text[],image_url text,veterinary_sector text,province text,district text,tehsil text,public_phone text,contact_email text,address text,google_maps_url text,profile_kind text,pvmc_number text,verification_status text,pvmc_verification_status text,is_published boolean,claimed_by uuid);
      alter table public.managed_people enable row level security;
      create policy fixture_managed_read on public.managed_people for select to anon,authenticated using(true);
      grant select(id,full_name) on public.managed_people to anon,authenticated;
      grant select on public.veterinarian_profiles to authenticated;
      grant usage on schema auth to anon;
      create function public.is_super_admin() returns boolean language sql stable as $$ select false $$;
      create table public.clinics(id uuid primary key, owner_id uuid not null, is_published boolean not null default true, verification_status text not null default 'approved');
      create table public.service_catalog(id uuid primary key, is_active boolean not null default true, slug text default 'tele-veterinary-consultation');
      create table public.clinic_services(clinic_id uuid,service_id uuid,is_active boolean,is_public boolean,booking_enabled boolean,duration_minutes integer,fee_min numeric,fee_max numeric,unique(clinic_id,service_id));
      create table public.clinic_members(clinic_id uuid,professional_user_id uuid,membership_status text);
      create table public.clinic_availability(id uuid primary key default gen_random_uuid(),clinic_id uuid,day_of_week smallint,is_open boolean,is_24_hours boolean,opens_at time,closes_at time,break_start time,break_end time,appointment_enabled boolean,slot_minutes integer);
      create table public.clinic_schedule_exceptions(clinic_id uuid,exception_date date,repeat_monthly boolean,is_closed boolean,opens_at time,closes_at time,appointment_enabled boolean,repeat_until date);
      create table public.clinic_appointment_requests(id uuid primary key,clinic_id uuid,requester_id uuid,service_id uuid,status text,scheduled_date date,scheduled_time time,owner_note text);
      create function public.set_updated_at() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
      create function public.can_manage_clinic(p_clinic_id uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.clinics c where c.id=p_clinic_id and c.owner_id=auth.uid()) $$;
      create function public.has_admin_permission(text) returns boolean language sql stable as $$ select false $$;
      grant usage on schema auth to authenticated;
      grant select on public.profiles,public.clinics,public.service_catalog,public.clinic_services,public.clinic_availability,public.clinic_schedule_exceptions,public.clinic_appointment_requests to authenticated;
      insert into public.profiles(id,full_name) values ('${vet}','First veterinarian'),('${customer}','Customer'),('${other}','Other'),('${vetTwo}','Second veterinarian'),('${incompleteVet}','Legacy veterinarian without a number');
      insert into public.veterinarian_profiles(user_id,pvmc_number,verification_status,pvmc_verification_status)
        values('${vet}','fixture-pvmc-1','approved','approved'),('${vetTwo}','fixture-pvmc-2','approved','approved'),('${incompleteVet}',E' \\t ','approved','approved');
      insert into public.registration_profile_details values ('${vetTwo}','{"offer_veterinary_services":false}'::jsonb);
      insert into public.managed_people(id,full_name,profile_kind,pvmc_number,verification_status,pvmc_verification_status,is_published,claimed_by) values
        ('00000000-0000-4000-8000-000000000061','Claimed vet profile','veterinarian','fixture-pvmc-1','approved','approved',true,'${vet}'),
        ('00000000-0000-4000-8000-000000000062','Legacy unclaimed vet profile','veterinarian','fixture-pvmc-unclaimed','approved','approved',true,null),
        ('00000000-0000-4000-8000-000000000063','Unclaimed vet with no number','veterinarian',null,'approved','approved',true,null),
        ('00000000-0000-4000-8000-000000000064','Allied professional with no number','professional',null,'approved','pending',true,null);
      insert into auth.users values ('${vet}','vet@example.com'),('${customer}','customer@example.com'),('${other}','other@example.com'),('${vetTwo}','vet2@example.com');
      insert into public.clinics(id,owner_id) values ('${clinicA}','${vet}'),('${clinicB}','${vet}');
      insert into public.service_catalog values ('${service}',true);
      insert into public.clinic_services values ('${clinicA}','${service}',true,true,true,30,500,2500),('${clinicB}','${service}',true,true,true,30,500,2500);
      insert into public.clinic_members values ('${clinicA}','${vetTwo}','active'),('${clinicA}','${incompleteVet}','active');
      insert into public.clinic_appointment_requests values ('${requestA}','${clinicA}','${customer}','${service}','new',null,null,null),('${requestB}','${clinicB}','${customer}','${service}','new',null,null,null),('${requestC}','${clinicA}','${customer}','${service}','new',null,null,null);
    `);
    const oldView = (source, name) => source.match(new RegExp(`create or replace view public\\.${name}\\b[^;]+;`, "i"))[0];
    await db.exec(oldView(await migration("20261125000300_private_registered_directory_contacts"), "public_veterinarians"));
    await db.exec(oldView(await migration("202608300003_master_closure_operations"), "public_managed_veterinarians"));
    await db.exec("grant select on public.public_veterinarians,public.public_managed_veterinarians to anon,authenticated;");
    await db.exec(await migration("20261127123000_consultation_foundation"));
    await db.exec(await migration("20261127183000_consultation_operations"));
    await db.query("insert into public.consultation_preferences(user_id,enabled,appointment,availability,audio,fee_pkr) values ($1,true,true,'appointment',true,1500)",[vet]);
    await db.query("update public.consultation_settings set enabled=true where id");
    await db.query("insert into public.consultation_test_accounts values ($1),($2)",[vet,customer]);
    await db.query("insert into public.consultation_sessions(id,requester,veterinarian,mode,state,expires_at) values ($1,$2,$3,'audio','ready',now()+interval '10 minutes')",[existingCall,customer,vet]);
    await db.exec(await migration("20261129194728_vet_appointment_engine_core"));
    await db.exec(await migration("20261207144500_vet_appointment_email_summary"));
    await db.exec(await migration("20261203183000_vet_practice_opt_in"));
    assert.deepEqual((await db.query("select user_id from public.public_veterinarians")).rows,[{user_id:vet}],"explicit No or a whitespace-only PVMC record is excluded; the eligible legacy account stays public");
    assert.deepEqual((await db.query("select full_name from public.public_managed_veterinarians order by full_name")).rows.map(row=>row.full_name),
      ["Claimed vet profile","Legacy unclaimed vet profile"],"a managed vet with a missing number never becomes public through legacy approval alone");
    await db.query(`insert into public.clinic_availability(clinic_id,day_of_week,is_open,is_24_hours,opens_at,closes_at,appointment_enabled,slot_minutes)
      select c.id, extract(dow from current_date+2)::smallint,true,false,'09:00','18:00',true,30 from public.clinics c`);
    const date = await futureDate();
    await db.query(`insert into public.veterinarian_appointment_availability(veterinarian_user_id,day_of_week,is_open,opens_at,closes_at,appointment_enabled,slot_minutes)
      values ($1,extract(dow from $2::date)::smallint,true,'09:00','18:00',true,30),($3,extract(dow from $2::date)::smallint,true,'09:00','18:00',true,30)`, [vet,date,vetTwo]);
    await login(vet);

    const schedule = (id, time) => db.query(
      "select public.confirm_clinic_appointment_request($1,$2,$3::date,$4::time,null,null) as id",
      [id, vet, date, time],
    );
    const assignIncompleteVet = (id) => db.query(
      "select public.confirm_clinic_appointment_request($1,$2,$3::date,'10:00',null,null)",
      [id,incompleteVet,date],
    );
    await assert.rejects(assignIncompleteVet(requestA),/recorded PVMC registration number is required/);
    const first = await schedule(requestA, "10:00");
    assert.ok(first.rows[0].id);
    assert.equal((await schedule(requestA, "10:00")).rows[0].id, first.rows[0].id, "retry is idempotent");
    await assert.rejects(assignIncompleteVet(requestA),/recorded PVMC registration number is required/);
    await db.exec("reset role");
    await db.query("update public.veterinarian_profiles set pvmc_number=null where user_id=$1",[vet]);
    await login(vet);
    assert.equal((await schedule(requestA,"10:00")).rows[0].id,first.rows[0].id,"already scheduled same-provider visit remains intact if legacy registration number is incomplete");
    await db.exec("reset role");
    await db.query("update public.veterinarian_profiles set pvmc_number='fixture-pvmc-1' where user_id=$1",[vet]);
    await login(vet);
    await assert.rejects(schedule(requestB, "10:20"), /already has an appointment/);
    assert.ok((await schedule(requestB, "10:30")).rows[0].id, "adjacent appointments do not overlap");
    const otherProviderBooking=()=>db.query("select public.confirm_clinic_appointment_request($1,$2,$3::date,$4::time,null,null) as id",[requestC,vetTwo,date,"10:00"]);
    await assert.rejects(otherProviderBooking(),/clinic has reached its appointment capacity/);
    await db.exec("reset role");
    await db.query("update public.clinic_availability set appointment_capacity=2 where clinic_id=$1",[clinicA]);
    await login(vet);
    assert.ok((await otherProviderBooking()).rows[0].id,"configured clinic capacity permits concurrent distinct clinicians");
    const openSlots=await db.query("select slot_time::text as slot from public.get_veterinarian_open_slots($1,$2::date)",[vet,date]);
    assert.ok(!openSlots.rows.some(row=>row.slot.startsWith("10:00")||row.slot.startsWith("10:30")),"public slot lookup excludes clinic bookings");

    await login(customer);
    const directBooking = () => db.query(`select public.request_veterinarian_appointment($1,$2,$3::date,'13:00','online','Pet owner','owner@example.com',null,'cat','Routine check-up') as id`,[vet,idempotency,date]);
    const requested = await directBooking();
    assert.ok(requested.rows[0].id);
    assert.equal((await directBooking()).rows[0].id,requested.rows[0].id,"duplicate form submission returns the original request");
    await db.exec("reset role");
    assert.equal((await db.query("select count(*)::int as n from public.appointment_notification_outbox where appointment_id=$1 and event_type='request_received'",[requested.rows[0].id])).rows[0].n,1,"request email is enqueued once");
    const { rows: [doctorEmail] } = await db.query(
      "select recipient_profile_id, body_text from public.appointment_notification_outbox where appointment_id=$1 and event_type='request_received'",
      [requested.rows[0].id],
    );
    assert.match(doctorEmail.body_text, new RegExp(`Booking reference: ${requested.rows[0].id}`));
    assert.equal(doctorEmail.recipient_profile_id, vet);
    assert.match(doctorEmail.body_text, /Customer: Pet owner/);
    assert.match(doctorEmail.body_text, /Visit type: Online consultation/);
    assert.doesNotMatch(doctorEmail.body_text, /Routine check-up/);
    assert.match(doctorEmail.body_text, /Requested time: .+ PKT/);
    assert.doesNotMatch(doctorEmail.body_text, /@/);

    await login(vet);
    assert.equal((await db.query("select public.get_my_vet_practice_intent() as enabled")).rows[0].enabled,true,"existing approved legacy visibility does not change");
    assert.equal((await db.query("select public.set_my_vet_practice_intent(false) as enabled")).rows[0].enabled,false);
    assert.equal((await db.query("select public.get_my_vet_practice_intent() as enabled")).rows[0].enabled,false,"own saved choice takes priority");
    await assert.rejects(db.query("insert into public.vet_practice_preferences(user_id,offers_services) values($1,true)",[vetTwo]),/row-level security/);
    assert.equal((await db.query("update public.consultation_preferences set fee_pkr=1600 where user_id=$1 returning fee_pkr",[vet])).rows.length,1,"hidden verified vet can still edit private settings");
    await db.exec("reset role; set role anon");
    assert.equal((await db.query("select user_id from public.public_veterinarians")).rows.length,0);
    assert.equal((await db.query("select user_id from public.public_veterinarian_appointment_offers")).rows.length,0);
    assert.equal((await db.query("select user_id from public.public_managed_veterinarians")).rows.length,1,"only unclaimed staff listing remains");
    assert.deepEqual((await db.query("select full_name from public.managed_people order by full_name")).rows.map(row=>row.full_name),
      ["Allied professional with no number","Legacy unclaimed vet profile"],
      "raw anonymous views cannot bypass veterinary controls and allied professionals do not require PVMC");
    await assert.rejects(db.query("select public.get_my_vet_practice_intent()"),/permission denied/);
    await assert.rejects(db.query("select private.vet_practice_intent($1)",[vet]),/permission denied/);
    await login(customer);
    await assert.rejects(db.query("select private.veterinarian_has_active_credential($1)",[vet]),/permission denied/);
    assert.equal((await db.query("select id from public.consultation_joinable($1)",[existingCall])).rows.length,1,"existing authorized call remains joinable after unlisting");
    await assert.rejects(db.query("select public.consultation_request($1,'audio',null)",[vet]),/Unavailable/);
    await assert.rejects(db.query("select * from public.get_veterinarian_open_slots($1,$2::date)",[vet,date]),/not accepting appointment requests/);
    await assert.rejects(db.query(`select public.request_veterinarian_appointment($1,'00000000-0000-4000-8000-000000000049',$2::date,'15:00','online','Pet owner','owner@example.com',null,'cat','New request')`,[vet,date]),/not accepting appointment requests/);
    await login(vet);
    await db.query("select public.confirm_veterinarian_appointment($1)",[requested.rows[0].id]);
    // An already accepted booking must still be manageable after unlisting.
    assert.equal((await db.query("select public.get_my_vet_practice_intent() as enabled")).rows[0].enabled,false);
    await db.exec("reset role");
    assert.equal((await db.query("select count(*)::int as n from public.appointment_notification_outbox where appointment_id=$1 and event_type='appointment_confirmed'",[requested.rows[0].id])).rows[0].n,1,"confirmation email is enqueued once");
    await login(vet);
    await db.query("select public.reschedule_veterinarian_appointment($1,$2::date,'14:00')",[requested.rows[0].id,date]);
    assert.equal((await db.query("select public.set_my_vet_practice_intent(true) as enabled")).rows[0].enabled,true,"owner can opt back in without a circular public gate");
    await assert.rejects(schedule(requestB,"14:00"),/already has an appointment/);
    await db.exec("reset role");
    assert.equal((await db.query("select count(*)::int as n from public.appointment_notification_outbox where appointment_id=$1 and event_type='appointment_rescheduled'",[requested.rows[0].id])).rows[0].n,1,"reschedule emits one retry-safe notification");
    await login(other);
    assert.equal((await db.query("select count(*)::int as n from public.vet_appointment_events where appointment_id=$1",[requested.rows[0].id])).rows[0].n,0,"unrelated users cannot read appointment history");
    await login(customer);
    assert.equal((await db.query("select count(*)::int as n from public.vet_appointment_events where appointment_id=$1",[requested.rows[0].id])).rows[0].n,3,"participants can read the audit trail");
    await login(vet);
    assert.ok((await schedule(requestB, "13:00")).rows[0].id,"old slot is released after rescheduling");
    const postConfirmationSlots=await db.query("select slot_time::text as slot from public.get_veterinarian_open_slots($1,$2::date)",[vet,date]);
    assert.ok(!postConfirmationSlots.rows.some(row=>row.slot.startsWith("14:00")),"rescheduled direct booking disappears from the new slot lookup");
    await login(customer);
    await assert.rejects(db.query(`select public.request_veterinarian_appointment($1,'00000000-0000-4000-8000-000000000042',$2::date,'10:00','online','Pet owner','owner@example.com',null,'cat','Another appointment')`,[vet,date]),/just booked/);

    await db.exec("reset role");
    await db.query(`insert into public.vet_appointments(id,requester_id,veterinarian_user_id,starts_at,ends_at,status,duration_minutes,booking_mode)
      values ($1,null,$2,now()+interval '5 days',now()+interval '5 days 30 minutes','requested',30,'online')`,[orphanAppointment,vet]);
    await login(other);
    await assert.rejects(db.query("select public.cancel_veterinarian_appointment($1)",[orphanAppointment]),/Not authorized/);

    await db.exec("reset role");
    await db.query(`insert into public.veterinarian_appointment_exceptions(veterinarian_user_id,exception_date,is_closed,appointment_enabled)
      values ($1,current_date+3,true,false)`,[vet]);
    await db.query("update public.consultation_preferences set appointment=false where user_id=$1",[vet]);
    await db.exec("set role anon");
    assert.equal((await db.query("select count(*)::int as n from public.veterinarian_appointment_exceptions")).rows[0].n,0,"public cannot see exceptions when provider has opted out");
    await db.exec("reset role");
    await db.query("update public.consultation_preferences set appointment=true where user_id=$1",[vet]);

    await db.exec("set role service_role");
    await db.query("select set_config('request.jwt.claim.role','service_role',false)");
    const targetNotification=(await db.query("select id from public.appointment_notification_outbox where appointment_id=$1 and event_type='request_received'",[requested.rows[0].id])).rows[0].id;
    const claimed=await db.query("select id,attempts from public.claim_appointment_notification_batch(5)");
    assert.ok(claimed.rows.some(row=>row.id===targetNotification),"service worker can claim queued notification");
    await db.query("select public.finish_appointment_notification($1,null,'temporary test failure')",[targetNotification]);
    assert.equal((await db.query("select delivery_status from public.appointment_notification_outbox where id=$1",[targetNotification])).rows[0].delivery_status,"pending","failed delivery is retried");
    await db.query("update public.appointment_notification_outbox set available_at=now() where id=$1",[targetNotification]);
    await db.query("select public.claim_appointment_notification_batch(5)");
    await db.query("select public.finish_appointment_notification($1,'provider-message-1',null)",[targetNotification]);
    assert.equal((await db.query("select delivery_status from public.appointment_notification_outbox where id=$1",[targetNotification])).rows[0].delivery_status,"sent","retry completion is persisted");

    await db.exec("reset role");
    await db.query("update public.clinic_appointment_requests set status='closed' where id=$1", [requestA]);
    assert.equal((await db.query("select status from public.vet_appointments where clinic_request_id=$1", [requestA])).rows[0].status, "cancelled");
    await login(vet);
    const clinicTestAppointment=(await db.query("select public.confirm_clinic_appointment_request($1,$2,$3::date,'10:00',1000,null) as id",[requestB,vet,date])).rows[0].id;
    assert.ok(clinicTestAppointment,"released slot can be booked by another request");

    await login(other);
    await assert.rejects(schedule(requestB, "12:00"), /Not authorized/);
    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select public.confirm_clinic_appointment_request($1,$2,$3::date,$4::time,null,null)", [requestB, vet, date, "12:00"]), /permission denied/);

    // Reviewed catalogue booking is independent of the legacy generic request.
    await db.exec(`
      reset role;
      create function public.is_account_active() returns boolean language sql stable as $$ select true $$;
      create function public.has_account_role(text) returns boolean language sql stable as $$ select $1='veterinarian' $$;
      create or replace function public.has_admin_permission(text) returns boolean language sql stable
        as $$ select $1='regulatory.review' and auth.uid()='${other}'::uuid $$;
      create table public.audit_logs(actor_id uuid, action text, entity_type text, entity_id uuid, metadata jsonb);
    `);
    await db.exec(await migration("20261203183100_vet_practice_service_catalog"));
    await db.exec(await migration("20261203184800_reviewed_vet_service_appointments"));
    const offer = "00000000-0000-4000-8000-000000000071";
    const offerKey = "00000000-0000-4000-8000-000000000072";
    await db.query(`insert into public.vet_practice_service_items
      (id,veterinarian_user_id,service_name,sector,specialty,categories,species,delivery_mode,price_mode,fee_pkr,is_active)
      values($1,$2,'Reviewed online consultation','pets','medicine',array['medicine'],array['dogs','cats'],'online','exact',1800,true)`,[offer,vet]);
    const visibleOffer = () => db.query("select species,revision from public.public_reviewed_vet_service_offers where id=$1 order by species",[offer]);
    const reviewedRequest = (revision, animal="dogs", key=offerKey) => db.query(`select public.request_reviewed_vet_service_appointment(
      $1,$2,$3::date,'17:00',$4,$5,'Customer','owner@example.com',null,$6,'Scope integration test') as id`,[vet,key,date,offer,revision,animal]);
    const reviewOffer = (decision, animal="dogs") => db.query("select public.review_vet_practice_service_scope($1,$2,$3,'Reviewed against professional evidence.')",[offer,animal,decision]);
    await login(customer);
    assert.equal((await visibleOffer()).rows.length,0,"provider-selected categories are not a booking authorization");
    await assert.rejects(reviewOffer("approved"),/Regulatory review permission/);
    await assert.rejects(reviewedRequest("not-reviewed"),/not approved for the selected animal/);
    await login(other);
    await reviewOffer("approved");
    await login(customer);
    const offers=(await visibleOffer()).rows;
    assert.deepEqual(offers.map(row=>row.species),["dogs"]);
    await assert.rejects(reviewedRequest(offers[0].revision,"cats"),/not approved for the selected animal/);
    await assert.rejects(reviewedRequest("stale-price"),/details changed/);
    const booked=(await reviewedRequest(offers[0].revision)).rows[0].id;
    const getSnapshot=()=>db.query("select fee_pkr,service_offer_id,service_offer_snapshot from public.vet_appointments where id=$1",[booked]);
    const before=(await getSnapshot()).rows[0];
    assert.equal(Number(before.fee_pkr),1800,"clinic or generic fee did not replace the exact service price");
    assert.equal(before.service_offer_id,offer);
    assert.equal(before.service_offer_snapshot.delivery,"online");
    await db.exec("reset role");
    await db.query("update public.vet_practice_service_items set fee_pkr=2400 where id=$1",[offer]);
    await login(customer);
    assert.equal((await visibleOffer()).rows.length,0,"fee changes require re-review");
    assert.equal((await reviewedRequest(offers[0].revision)).rows[0].id,booked,"identical retries return existing snapshot");
    await assert.rejects(reviewedRequest(offers[0].revision,"cats"),/already bound/);
    assert.deepEqual((await getSnapshot()).rows[0],before,"old visits keep original service and fee");
    await login(vet);
    await assert.rejects(db.query("select public.confirm_veterinarian_appointment($1)",[booked]),/no longer matches the reviewed offer/);

    // Full synthetic journey on this isolated database. Execute the exact live-candidate
    // registration functions from their checked-in migration against fixture relations.
    await db.exec(`
      reset role;
      alter table public.profiles add column primary_role text;
      alter table public.veterinarian_profiles add column rejection_reason text,
        add column verified_at timestamptz, add column verified_by uuid;
      create type public.profile_visibility as enum ('owner_only','public');
      create table public.registration_completion_gate (
        user_id uuid primary key, registration_intent text, student_track text,
        completed_at timestamptz, submitted_at timestamptz, review_status text not null default 'pending',
        review_note text, reviewed_at timestamptz, reviewed_by uuid
      );
      create table public.registration_evidence (
        id uuid primary key default gen_random_uuid(), user_id uuid not null, document_type text not null,
        verification_status text not null default 'draft', created_at timestamptz not null default now(),
        reviewed_at timestamptz, reviewed_by uuid
      );
      create or replace function public.has_admin_permission(text) returns boolean language sql stable
       as $$ select $1 in ('regulatory.review','profiles.review') and auth.uid()='${other}'::uuid $$;
    `);
    const registrationSql=await migration("20261101162000_separate_clinic_publication_from_registration");
    for (const name of ["complete_registration_submission","review_registration_submission"]) {
      const begin=registrationSql.indexOf("CREATE OR REPLACE FUNCTION public."+name+"(");
      const opened=registrationSql.indexOf("$function$",begin);
      const closed=registrationSql.indexOf("$function$",opened+10);
      const endOfFunction=registrationSql.indexOf(";",closed);
      assert.ok(begin>=0 && opened>begin && closed>opened && endOfFunction>closed, `latest registration migration contains ${name}`);
      await db.exec(registrationSql.slice(begin,endOfFunction+1));
    }
    await db.exec(`
      revoke all on function public.complete_registration_submission() from public;
      grant execute on function public.complete_registration_submission() to authenticated;
      revoke all on function public.review_registration_submission(uuid,text,text,uuid,text) from public;
      grant execute on function public.review_registration_submission(uuid,text,text,uuid,text) to authenticated;
    `);
    await db.exec(await migration("20261203183200_vet_practice_service_drafts"));
    const journeyVet="00000000-0000-4000-8000-000000000081";
    const draftToken="00000000-0000-4000-8000-000000000083";
    const newerToken="00000000-0000-4000-8000-000000000084";
    const journeyKey="00000000-0000-4000-8000-000000000085";
    // Test identity/evidence rows only: no real Supabase Auth, Storage or email.
    await db.query("insert into auth.users values ($1,'vet-journey@example.invalid')",[journeyVet]);
    await db.query("insert into public.profiles(id,full_name,primary_role) values ($1,'Synthetic Vet Journey','veterinarian')",[journeyVet]);
    await db.query("insert into public.veterinarian_profiles(user_id,pvmc_number,verification_status,pvmc_verification_status) values ($1,'synthetic-only','pending','pending')",[journeyVet]);
    await db.query("insert into public.registration_completion_gate(user_id) values ($1)",[journeyVet]);
    await db.query("insert into public.registration_profile_details values ($1,'{\"offer_veterinary_services\":true}'::jsonb)",[journeyVet]);
    const draftPayload=(token)=>({token,sector:"livestock",categories:["medicine"],species:["goats"],other:"",name:"Clinical consultation",delivery:"online",price:"exact",fee:"900"});
    await login(journeyVet);
    await assert.rejects(db.query("select public.complete_registration_submission()"),/Required document is missing/);
    await db.exec("reset role");
    await db.query("insert into public.registration_evidence(user_id,document_type) select $1,unnest(array['profile_photo','degree_certificate','pvmc_registration'])",[journeyVet]);
    await login(journeyVet);
    await db.query("select public.complete_registration_submission()");
    await db.query("insert into public.vet_practice_service_drafts(veterinarian_user_id,revision,draft) values($1,$2,$3)",[journeyVet,draftToken,JSON.stringify(draftPayload(draftToken))]);
    await login(customer);
    assert.equal((await db.query("select * from public.vet_practice_service_drafts")).rows.length,0,"customer cannot read a veterinarian's draft");
    await assert.rejects(db.query("select public.review_registration_submission($1,'approved','fixture',$2,null)",[journeyVet,customer]),/Profile review permission/);
    await login(journeyVet);
    assert.equal((await db.query("update public.vet_practice_service_drafts set revision=$2,draft=$3 where veterinarian_user_id=$1 and revision=$4 returning revision",[journeyVet,newerToken,JSON.stringify(draftPayload(newerToken)),draftToken])).rows[0].revision,newerToken);
    assert.equal((await db.query("update public.vet_practice_service_drafts set revision=$2,draft=$3 where veterinarian_user_id=$1 and revision=$2 returning revision",[journeyVet,draftToken,JSON.stringify(draftPayload(draftToken))])).rows.length,0,"stale browser cannot overwrite newer draft");
    assert.equal((await db.query("select * from public.public_reviewed_vet_service_offers where veterinarian_user_id=$1",[journeyVet])).rows.length,0,"draft never creates a public service");
    await login(other);
    await db.query("select public.review_registration_submission($1,'approved','synthetic profile approval',$2,null)",[journeyVet,other]);
    assert.equal((await db.query("select * from public.public_veterinarians where user_id=$1",[journeyVet])).rows.length,0,"profile approval is not PVMC approval");
    await db.exec("reset role");
    // Test prerequisite only; independent human PVMC evidence verification is not simulated.
    await db.query("update public.veterinarian_profiles set pvmc_verification_status='approved' where user_id=$1",[journeyVet]);
    await db.query("insert into public.consultation_preferences(user_id,enabled,appointment,availability,fee_pkr) values($1,true,true,'appointment',1200)",[journeyVet]);
    await db.query("insert into public.veterinarian_appointment_availability(veterinarian_user_id,day_of_week,is_open,opens_at,closes_at,appointment_enabled,slot_minutes) values($1,extract(dow from $2::date)::smallint,true,'09:00','18:00',true,30)",[journeyVet,date]);
    await login(journeyVet);
    const journeyOffer=(await db.query("insert into public.vet_practice_service_items(veterinarian_user_id,service_name,sector,specialty,categories,species,delivery_mode,price_mode,fee_pkr,is_active) values($1,'Clinical consultation','livestock','medicine',array['medicine'],array['goats'],'online','exact',900,true) returning id",[journeyVet])).rows[0].id;
    assert.equal((await db.query("select * from public.public_reviewed_vet_service_offers where id=$1",[journeyOffer])).rows.length,0,"an active listing cannot bypass reviewer scope");
    await login(other);
    await db.query("select public.review_vet_practice_service_scope($1,'goats','approved','Synthetic evidence checked by reviewer')",[journeyOffer]);
    await login(customer);
    const publicOffer=(await db.query("select revision from public.public_reviewed_vet_service_offers where id=$1 and species='goats'",[journeyOffer])).rows[0];
    assert.ok(publicOffer?.revision);
    const journeyAppointment=(await db.query("select public.request_reviewed_vet_service_appointment($1,$2,$3::date,'17:00',$4,$5,'Synthetic customer','customer@example.invalid',null,'goats','Synthetic booking') as id",[journeyVet,journeyKey,date,journeyOffer,publicOffer.revision])).rows[0].id;
    const snapshot=(await db.query("select fee_pkr,status,service_offer_snapshot from public.vet_appointments where id=$1",[journeyAppointment])).rows[0];
    assert.equal(Number(snapshot.fee_pkr),900);
    assert.equal(snapshot.service_offer_snapshot.species,"goats");
    await db.exec(`reset role;
      alter table auth.users add column email_confirmed_at timestamptz, add column phone_confirmed_at timestamptz;`);
    await db.exec(await migration("20261204005400_synthetic_consultation_checkout"));
    for(const layer of ["candidate-schema","animal-lifecycle-candidate","animal-checkout-history-candidate","clinical-test-visit-candidate"]){
      await db.exec(await readFile(new URL(`../docs/clinical-addon/${layer}.sql`,import.meta.url),"utf8"));
    }
    const successor="00000000-0000-4000-8000-000000000088";
    await db.query("insert into public.profiles(id,full_name,primary_role) values($1,'Synthetic next owner','customer')",[successor]);
    await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'next-owner@example.invalid',now())",[successor]);
    await db.query("insert into private.vc_checkout_test_accounts values($1)",[successor]);
    await login(customer);
    await assert.rejects(db.query("select public.create_synthetic_checkout_animal('Demo goat','livestock','goats')"), /unavailable/);
    await db.exec("reset role");
    await db.query("update auth.users set email_confirmed_at=now() where id in ($1,$2,$3)",[customer,journeyVet,other]);
    await db.query("insert into private.vc_checkout_test_accounts values($1),($2),($3)",[customer,journeyVet,other]);
    const checkout = (animalId,key=journeyKey,time="17:00") => db.query(
      "select public.start_synthetic_reviewed_checkout($1,$2,$3,$4::date,$5::time,$6,$7,'Synthetic customer','customer@example.invalid',null,'Synthetic booking') as id",
      [animalId,journeyVet,key,date,time,journeyOffer,publicOffer.revision]);
    const checkoutStatus = async id => (await db.query("select * from public.get_synthetic_checkout_status($1)",[id])).rows[0];
    const testEvent = (amount, id=journeyAppointment) => db.query("select public.reconcile_synthetic_checkout($1,'fixture_test001',$2,'PKR')",[id,amount]);
    await login(journeyVet);
    await assert.rejects(db.query("select public.confirm_veterinarian_appointment($1)",[journeyAppointment]), /Start the synthetic checkout/);
    await login(customer);
    const animalId=(await db.query("select public.create_synthetic_checkout_animal('Demo goat','livestock','goats') as id")).rows[0].id;
    assert.equal((await checkout(animalId)).rows[0].id, journeyAppointment);
    assert.equal((await checkout(animalId)).rows[0].id, journeyAppointment, "checkout retry keeps the same booking");
    const patient=(await db.query("insert into public.clinical_animals(owner_id,name,species) values($1,'Demo goat','Goat') returning id",[customer])).rows[0].id;
    assert.equal((await db.query("select public.link_my_test_checkout_animal($1,$2) as id",[journeyAppointment,patient])).rows[0].id,patient);
    assert.equal((await db.query("select * from public.list_my_animal_history_preview($1)",[patient])).rows[0].event_status,"requested");
    assert.equal((await checkoutStatus(journeyAppointment)).status, "awaiting_payment_test");
    await assert.rejects(checkout(animalId,"00000000-0000-4000-8000-000000000086"), /checkout already holds/);
    await assert.rejects(testEvent(90000), /permission denied/);
    await login(other);
    assert.equal(await checkoutStatus(journeyAppointment),undefined);
    await assert.rejects(checkout(animalId), /Animal profile not available/);
    await login(journeyVet);
    await assert.rejects(db.query("select public.confirm_veterinarian_appointment($1)",[journeyAppointment]), /only after verified payment/);
    await db.exec("reset role; set role service_role");
    await assert.rejects(testEvent(90001), /amount or booking/);
    await testEvent(90000);
    await testEvent(90000);
    await login(customer);
    assert.equal((await checkoutStatus(journeyAppointment)).status,"awaiting_doctor_test");
    await assert.rejects(db.query("select public.confirm_veterinarian_appointment($1)",[journeyAppointment]), /Not authorized/);
    await login(journeyVet);
    await db.query("select public.confirm_veterinarian_appointment($1)",[journeyAppointment]);
    assert.equal((await checkoutStatus(journeyAppointment)).status,"confirmed_test");
    await db.exec("reset role");
    assert.deepEqual((await db.query("select event from private.vc_checkout_test_events where appointment_id=$1 order by event",[journeyAppointment])).rows.map(r=>r.event),
      ["confirmed","held","test_payment_reconciled"],"only one durable event per successful transition");
    await login(customer);
    const formCheckout = (name,species) => db.query("select public.start_synthetic_reviewed_checkout_form($1,$2,$3,$4,$5::date,'16:30',$6,$7,'Synthetic customer','customer@example.invalid',null,'Synthetic booking') as id",
      [name,species,journeyVet,"00000000-0000-4000-8000-000000000087",date,journeyOffer,publicOffer.revision]);
    const expiredId=(await formCheckout("Another goat","goats")).rows[0].id;
    assert.equal((await formCheckout("Another goat","goats")).rows[0].id,expiredId);
    await assert.rejects(formCheckout("Another goat","cats"), /different species/);
    await db.exec("reset role");
    await db.query("update private.vc_checkout_tests set hold_until=now()-interval '1 second' where appointment_id=$1",[expiredId]);
    await login(customer);
    assert.equal((await checkoutStatus(expiredId)).status,"expired_test");
    await db.exec("reset role; set role service_role");
    await assert.rejects(testEvent(90000,expiredId), /reconciliation review/);
    await login(journeyVet);
    await assert.rejects(db.query("select public.confirm_veterinarian_appointment($1)",[expiredId]), /only after verified payment/);
    assert.equal((await db.query("select status from public.vet_appointments where id=$1",[journeyAppointment])).rows[0].status,"scheduled");
    // Observe the original reviewed booking through a completed test care journey. The fixture advances
    // the appointment timestamp rather than waiting in CI; this bypass is not exposed by any app RPC.
    const publish=()=>db.query("select public.publish_my_test_visit($1,'Fictional visit review','Fictional vaccine record',current_date) as id",[journeyAppointment]);
    await assert.rejects(publish(),/Visit not available/);
    await db.exec("reset role");
    await db.exec("alter table public.vet_appointments disable trigger vc_checkout_test_schedule_guard");
    try {
      await db.query("update public.vet_appointments set starts_at=now()-interval '1 hour',ends_at=now()-interval '30 minutes' where id=$1",[journeyAppointment]);
    } finally {
      await db.exec("alter table public.vet_appointments enable trigger vc_checkout_test_schedule_guard");
    }
    await login(journeyVet);
    await assert.rejects(publish(),/Exact approved species/);
    await db.exec("reset role");
    await db.query("insert into public.clinical_species_grants values($1,'Goat','approved')",[journeyVet]);
    await login(journeyVet);
    const visit=(await publish()).rows[0].id;
    assert.equal((await publish()).rows[0].id,visit);
    await login(customer);
    const history=(await db.query("select * from public.list_my_animal_history_preview($1)",[patient])).rows;
    assert.ok(history.some(row=>row.event_type==="published_test_visit" && row.event_id===visit));
    const readVisit=()=>db.query("select * from public.get_my_test_visit_record($1)",[visit]);
    assert.equal((await readVisit()).rows[0].summary,"Fictional visit review");
    await login(other);
    assert.equal((await readVisit()).rows.length,0,"a profile reviewer did not gain care-record access");
    await login(customer);
    const transfer=(await db.query("select public.request_my_animal_transfer($1,$2,'sale') as id",[patient,successor])).rows[0].id;
    await login(successor);
    await db.query("select public.respond_to_my_animal_transfer($1,true)",[transfer]);
    assert.equal((await readVisit()).rows.length,0,"new owner does not gain earlier private visit");
    await login(customer);
    assert.equal((await readVisit()).rows.length,1,"record was not lost on transfer");
    await db.exec("reset role");
    const [relationAudit,linkAudit,grantAudit]=(
      await readFile(new URL("../supabase/preflight/20261204_pr178_backend_graph.sql",import.meta.url),"utf8")
    ).split(";\n\n");
    const relations=(await db.query(relationAudit)).rows;
    for(const name of ["private.vc_checkout_tests","private.clinical_test_checkout_animals","private.clinical_published_test_visits"]){
      assert.equal(relations.find(r=>r.relation_name===name)?.result,"present_catalog_checks_only");
    }
    const links=(await db.query(linkAudit)).rows;
    assert.equal(links.length,15);
    assert.ok(links.every(r=>r.result==="validated_fk"), JSON.stringify(links.filter(r=>r.result!=="validated_fk")));
    const grants=(await db.query(grantAudit)).rows;
    const clinicalGrants=grants.filter(r=>!r.signature.startsWith("public.company_id_from_legacy_user"));
    assert.ok(clinicalGrants.every(r=>r.result==="execute_grant_matches"),JSON.stringify(clinicalGrants));
    // Connect the existing clinic booking and calendar engine to private synthetic accounts.
    await db.exec(await migration("20261125000400_managed_clinic_records"));
    await db.exec(await readFile(new URL("../docs/clinical-addon/clinic-test-accounts-candidate.sql",import.meta.url),"utf8"));
    await db.query("update auth.users set email_confirmed_at=now() where id=$1",[vet]);
    await db.query("insert into private.vc_checkout_test_accounts values($1)",[vet]);
    const finishClinicVisit=()=>db.query("select public.complete_clinic_test_appointment($1)",[clinicTestAppointment]);
    const settleClinic=(amount=100000,event="fixture_clinic_payment001",terms=true)=>db.query(
      "select public.record_clinic_test_settlement($1,$2,$3,'PKR',$4) as id",[clinicTestAppointment,event,amount,terms]);
    const clinicStatement=()=>db.query("select * from public.get_my_clinic_test_statement($1)",[clinicTestAppointment]);
    await login(other);
    await assert.rejects(finishClinicVisit(),/assigned active team member/);
    await login(vet);
    await assert.rejects(finishClinicVisit(),/finished scheduled/);
    await assert.rejects(settleClinic(),/permission denied/);
    await db.exec("reset role; set role service_role");
    await assert.rejects(settleClinic(),/Completed clinic test visit/);
    await db.exec("reset role");
    // Test clock simulation after real booking/rescheduling and before clinician completion.
    await db.query("update public.vet_appointments set starts_at=now()-interval '1 hour',ends_at=now()-interval '30 minutes' where id=$1",[clinicTestAppointment]);
    await login(vet);
    await finishClinicVisit();
    await finishClinicVisit();
    await db.exec("reset role; set role service_role");
    await assert.rejects(settleClinic(99999),/confirmed clinic fee/);
    await assert.rejects(settleClinic(100000,"fixture_clinic_payment001",false),/Approved synthetic/);
    const clinicInvoice=(await settleClinic()).rows[0].id;
    assert.equal((await settleClinic()).rows[0].id,clinicInvoice);
    await assert.rejects(settleClinic(100000,"fixture_clinic_payment002"),/already recorded/);
    await db.exec("reset role");
    assert.equal((await db.query("select count(*)::int as n from public.clinic_payments where invoice_id=$1",[clinicInvoice])).rows[0].n,1);
    await login(customer);
    const receipt=(await clinicStatement()).rows[0];
    assert.equal(Number(receipt.received_paisa),100000);
    assert.equal(receipt.provider_paisa,null,"customer receipt does not expose the provider split");
    await assert.rejects(db.query("select * from public.clinic_invoices"),{code:"42501"});
    await login(other);
    assert.equal((await clinicStatement()).rows.length,0);
    await login(vet);
    const statement=(await clinicStatement()).rows[0];
    assert.equal(Number(statement.platform_paisa),10000);
    assert.equal(Number(statement.provider_paisa),90000);
  } finally {
    await db.close();
  }
});
