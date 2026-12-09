-- STAGING ONLY, after notification migration. Synthetic records; no provider calls.
-- Require an empty queue and an isolated staging connection. Never run against production.
begin;
do $qa$ begin if exists(select 1 from public.appointment_notification_outbox) then raise exception 'Staging queue must be empty for this fixture'; end if; end $qa$;
insert into auth.users(id,email,aud,role,email_confirmed_at) values('a2140000-0000-4000-8000-000000000001','notification-qa@example.invalid','authenticated','authenticated',now());
insert into public.profiles(id,email,full_name,account_status) values('a2140000-0000-4000-8000-000000000001','notification-qa@example.invalid','Synthetic QA','active') on conflict(id) do nothing;
insert into public.vet_appointments(id,veterinarian_user_id,starts_at,ends_at,duration_minutes,status) values('b2140000-0000-4000-8000-000000000001','a2140000-0000-4000-8000-000000000001',now()+interval '1 day',now()+interval '1 day 30 minutes',30,'requested');
insert into public.appointment_notification_outbox(id,appointment_id,recipient_profile_id,recipient_email,event_type,idempotency_key,subject,body_text) values('c2140000-0000-4000-8000-000000000001','b2140000-0000-4000-8000-000000000001','a2140000-0000-4000-8000-000000000001','notification-qa@example.invalid','request_received','vc-qa-214','Synthetic','Synthetic');
create temp table qa_results(test text,passed boolean); grant select,insert on qa_results to service_role;
create temp table qa_claims(token uuid); grant select,insert on qa_claims to service_role;
set local role service_role;
insert into qa_claims select claim_token from public.claim_appointment_notification_batch_v2(5) where id='c2140000-0000-4000-8000-000000000001';
insert into qa_results values ('claim token assigned',exists(select 1 from qa_claims where token is not null)),('wrong token denied',not public.finish_appointment_notification_v2('c2140000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','fake',null,false));
select public.finish_appointment_notification('c2140000-0000-4000-8000-000000000001','fake',null);
insert into qa_results values ('legacy ack fenced',exists(select 1 from public.appointment_notification_outbox where id='c2140000-0000-4000-8000-000000000001' and delivery_status='processing'));
update public.appointment_notification_outbox set locked_at=now()-interval '16 minutes' where id='c2140000-0000-4000-8000-000000000001';
insert into qa_results select 'legacy claim fenced',not exists(select 1 from public.claim_appointment_notification_batch(5) where id='c2140000-0000-4000-8000-000000000001');
insert into qa_results select 'reclaim rotates token',claim_token<>(select token from qa_claims) from public.claim_appointment_notification_batch_v2(5) where id='c2140000-0000-4000-8000-000000000001';
insert into qa_results values ('old token cannot complete new claim',not public.finish_appointment_notification_v2('c2140000-0000-4000-8000-000000000001',(select token from qa_claims),'fake',null,false));
insert into qa_results select 'valid token retries',public.finish_appointment_notification_v2(id,claim_token,null,'synthetic provider failure',false) from public.appointment_notification_outbox where id='c2140000-0000-4000-8000-000000000001';
insert into qa_results values ('retry persisted',exists(select 1 from public.appointment_notification_outbox where id='c2140000-0000-4000-8000-000000000001' and delivery_status='pending' and claim_token is null));
update public.appointment_notification_outbox set available_at=now() where id='c2140000-0000-4000-8000-000000000001';
insert into qa_results select 'accepted with provider id',public.finish_appointment_notification_v2(id,claim_token,'synthetic-accepted',null,false) from public.claim_appointment_notification_batch_v2(5) where id='c2140000-0000-4000-8000-000000000001';
insert into qa_results values ('acceptance persisted',exists(select 1 from public.appointment_notification_outbox where id='c2140000-0000-4000-8000-000000000001' and delivery_status='sent' and provider_message_id='synthetic-accepted'));
reset role;
insert into qa_results values ('anonymous cannot claim',not has_function_privilege('anon','public.claim_appointment_notification_batch_v2(integer)','EXECUTE')),('authenticated cannot acknowledge',not has_function_privilege('authenticated','public.finish_appointment_notification_v2(uuid,uuid,text,text,boolean)','EXECUTE'));
select * from qa_results order by test;
do $qa$ begin if (select count(*) from qa_results)<>12 or exists(select 1 from qa_results where passed is not true) then raise exception 'Notification QA failed'; end if; end $qa$;
rollback;
