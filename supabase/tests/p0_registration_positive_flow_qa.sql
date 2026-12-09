-- ISOLATED STAGING ONLY. SQL-level test of synthetic evidence metadata; not a real storage upload or browser test.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at,raw_user_meta_data) values
('a2180000-0000-4000-8000-000000000001','qa-customer@example.invalid','authenticated','authenticated',now(),'{}'),
('a2180000-0000-4000-8000-000000000002','qa-clinic@example.invalid','authenticated','authenticated',now(),'{"registration_intent":"clinic"}'),
('a2180000-0000-4000-8000-000000000003','qa-reviewer@example.invalid','authenticated','authenticated',now(),'{}');
insert into public.profiles(id,email,full_name,account_status,primary_role)
select id,email,'Synthetic QA','active',case when id='a2180000-0000-4000-8000-000000000002' then 'company'::public.account_role else 'user'::public.account_role end from auth.users where id in ('a2180000-0000-4000-8000-000000000001','a2180000-0000-4000-8000-000000000002','a2180000-0000-4000-8000-000000000003') on conflict(id) do update set account_status='active',primary_role=excluded.primary_role;
insert into public.user_roles(user_id,role) values('a2180000-0000-4000-8000-000000000003','super_admin') on conflict do nothing;
insert into public.company_profiles(user_id,company_name,slug) values('a2180000-0000-4000-8000-000000000002','Synthetic Clinic Co','qa-clinic-co') on conflict(user_id) do update set company_name=excluded.company_name,slug=excluded.slug;
insert into public.clinics(id,owner_id,slug,clinic_name) values('b2180000-0000-4000-8000-000000000001','a2180000-0000-4000-8000-000000000002','qa-clinic','Synthetic Clinic');
insert into public.registration_profile_details(user_id,category_details) values('a2180000-0000-4000-8000-000000000002','{"organization_name":"Synthetic Clinic Co","company_registration_number":"QA-SYNTHETIC","facility_address":"Synthetic address","facility_type":"Clinic"}') on conflict(user_id) do update set category_details=excluded.category_details;
-- Synthetic metadata only; no real files, object API calls, or persistent storage changes.
insert into storage.objects(bucket_id,name,owner_id) values
('registration-evidence','a2180000-0000-4000-8000-000000000001/qa.png','a2180000-0000-4000-8000-000000000001'),
('registration-evidence','a2180000-0000-4000-8000-000000000002/qa.png','a2180000-0000-4000-8000-000000000002'),
('registration-evidence','a2180000-0000-4000-8000-000000000002/qa.pdf','a2180000-0000-4000-8000-000000000002');
insert into public.registration_evidence(user_id,document_type,storage_path,original_filename,content_type,file_size,verification_status) values
('a2180000-0000-4000-8000-000000000001','profile_photo','a2180000-0000-4000-8000-000000000001/qa.png','qa.png','image/png',100,'draft'),
('a2180000-0000-4000-8000-000000000002','company_logo','a2180000-0000-4000-8000-000000000002/qa.png','qa.png','image/png',100,'draft'),
('a2180000-0000-4000-8000-000000000002','clinic_registration','a2180000-0000-4000-8000-000000000002/qa.pdf','qa.pdf','application/pdf',100,'draft');
create temp table qa_flow(test text,passed boolean);grant select,insert on qa_flow to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2180000-0000-4000-8000-000000000001',true);
select public.complete_registration_submission();
insert into qa_flow values('customer submitted without legacy CNIC',exists(select 1 from public.registration_completion_gate where user_id=auth.uid() and submitted_at is not null and review_status='pending')),('customer evidence pending',exists(select 1 from public.registration_evidence where user_id=auth.uid() and verification_status='pending')),('other account evidence private',not exists(select 1 from public.registration_evidence where user_id='a2180000-0000-4000-8000-000000000002'));
do $qa$ begin begin perform public.review_registration_submission(auth.uid(),'approved',null,auth.uid(),null);insert into qa_flow values('self approval denied',false);exception when raise_exception then insert into qa_flow values('self approval denied',sqlerrm='Profile review permission is required');end;end;$qa$;
select set_config('request.jwt.claim.sub','a2180000-0000-4000-8000-000000000002',true);
select public.complete_registration_submission();
insert into qa_flow values('clinic company submitted',exists(select 1 from public.registration_completion_gate where user_id=auth.uid() and submitted_at is not null and registration_intent='clinic'));
select set_config('request.jwt.claim.sub','a2180000-0000-4000-8000-000000000003',true);
select public.review_registration_submission('a2180000-0000-4000-8000-000000000001','approved',null,auth.uid(),null);
select public.review_registration_submission('a2180000-0000-4000-8000-000000000002','approved',null,auth.uid(),null);
reset role;
insert into qa_flow values('customer approved',exists(select 1 from public.registration_completion_gate where user_id='a2180000-0000-4000-8000-000000000001' and review_status='approved')),('company registration approved',exists(select 1 from public.registration_completion_gate where user_id='a2180000-0000-4000-8000-000000000002' and review_status='approved')),('canonical company and ownership created',exists(select 1 from public.companies c join public.company_members m on m.company_id=c.id where c.legacy_company_user_id='a2180000-0000-4000-8000-000000000002' and m.user_id=c.legacy_company_user_id and m.is_current and m.member_role='owner')),('clinic still unpublished and pending',exists(select 1 from public.clinics where id='b2180000-0000-4000-8000-000000000001' and not is_published and verification_status='pending')),('clinic not in public directory',not exists(select 1 from public.public_clinics where id='b2180000-0000-4000-8000-000000000001'));
select * from qa_flow order by test;
do $qa$ begin if (select count(*) from qa_flow)<>10 or exists(select 1 from qa_flow where passed is not true) then raise exception 'Registration flow QA failed';end if;end;$qa$;
rollback;
