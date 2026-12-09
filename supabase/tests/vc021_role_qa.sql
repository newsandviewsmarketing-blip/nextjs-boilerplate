-- VC-021: Run ONLY against staging after the seven required migrations.
-- SQL role simulation, not a browser/OTP test. All rows and privileges roll back.
begin;
insert into auth.users(id,email,aud,role) values
('a2100000-0000-4000-8000-000000000001','vc021-owner@example.invalid','authenticated','authenticated'),
('a2100000-0000-4000-8000-000000000002','vc021-editor@example.invalid','authenticated','authenticated'),
('a2100000-0000-4000-8000-000000000003','vc021-outsider@example.invalid','authenticated','authenticated'),
('a2100000-0000-4000-8000-000000000004','vc021-former@example.invalid','authenticated','authenticated'),
('a2100000-0000-4000-8000-000000000005','vc021-admin@example.invalid','authenticated','authenticated');
insert into public.profiles(id,email,full_name,account_status) select id,email,'QA synthetic','active' from auth.users where email in ('vc021-owner@example.invalid','vc021-editor@example.invalid','vc021-outsider@example.invalid','vc021-former@example.invalid','vc021-admin@example.invalid') on conflict(id) do update set account_status='active';
insert into public.user_roles(user_id,role) values('a2100000-0000-4000-8000-000000000005','super_admin') on conflict do nothing;
insert into public.companies(id,canonical_name,verification_status,is_published,record_status) values
('b2100000-0000-4000-8000-000000000001','VC021 QA A','approved',true,'active'),('b2100000-0000-4000-8000-000000000002','VC021 QA B','approved',true,'active'),('b2100000-0000-4000-8000-000000000003','VC021 QA inactive','approved',false,'inactive');
insert into public.company_members(company_id,user_id,member_role,permissions,membership_status,verification_status,is_current) values
('b2100000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000001','owner','{}','active','approved',true),
('b2100000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000002','employee','{products.manage}','active','approved',true),
('b2100000-0000-4000-8000-000000000001','a2100000-0000-4000-8000-000000000004','employee','{company.manage}','active','approved',false),
('b2100000-0000-4000-8000-000000000003','a2100000-0000-4000-8000-000000000001','owner','{}','active','approved',true);
insert into public.company_private_contacts(id,company_id,full_name,email,is_public) values
('c2100000-0000-4000-8000-000000000001','b2100000-0000-4000-8000-000000000001','Synthetic leader','private@example.invalid',true);
create temp table qa_result(test text,passed boolean);
grant select,insert on qa_result to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000001',true);
insert into qa_result values ('owner permitted own company',public.company_has_permission('b2100000-0000-4000-8000-000000000001','company.manage')),('owner denied other company',not public.company_has_permission('b2100000-0000-4000-8000-000000000002','company.manage')),('owner denied inactive company',not public.company_has_permission('b2100000-0000-4000-8000-000000000003','company.manage')),('owner private management visible',exists(select 1 from public.company_private_contacts where id='c2100000-0000-4000-8000-000000000001'));
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000002',true);
insert into qa_result values ('product editor scoped access',public.company_has_permission('b2100000-0000-4000-8000-000000000001','products.manage')),('product editor denied management',not public.company_has_permission('b2100000-0000-4000-8000-000000000001','company.manage')),('product editor cannot read private management',not exists(select 1 from public.company_private_contacts where id='c2100000-0000-4000-8000-000000000001'));
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000003',true);
insert into qa_result values ('outsider denied',not public.company_has_permission('b2100000-0000-4000-8000-000000000001','company.manage')),('outsider cannot read private management',not exists(select 1 from public.company_private_contacts where id='c2100000-0000-4000-8000-000000000001'));
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000004',true);
insert into qa_result values ('non-current member denied',not public.company_has_permission('b2100000-0000-4000-8000-000000000001','company.manage')),('non-current private contacts denied',not exists(select 1 from public.company_private_contacts where id='c2100000-0000-4000-8000-000000000001'));
select set_config('request.jwt.claim.sub','a2100000-0000-4000-8000-000000000005',true);
insert into qa_result values ('admin recognized',public.is_admin()),('admin private management visible',exists(select 1 from public.company_private_contacts where id='c2100000-0000-4000-8000-000000000001'));
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
insert into qa_result values ('anonymous sees opted-in leadership but masked email',exists(select 1 from public.public_company_leadership where id='c2100000-0000-4000-8000-000000000001' and email is null)),('anonymous has no private table select grant',not has_table_privilege('anon','public.company_private_contacts','SELECT'));
reset role;
select * from qa_result order by test;
do $qa$ begin
 if (select count(*) from qa_result) <> 15 or exists(select 1 from qa_result where passed is not true) then raise exception 'VC-021 role QA failed'; end if;
end $qa$;
rollback;
