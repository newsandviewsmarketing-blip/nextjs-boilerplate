-- Isolated staging only; transaction rollback.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at) values('a2190000-0000-4000-8000-000000000001','qa-dates@example.invalid','authenticated','authenticated',now());
insert into public.profiles(id,email,full_name,account_status) values('a2190000-0000-4000-8000-000000000001','qa-dates@example.invalid','Synthetic QA','active') on conflict(id) do update set account_status='active';
insert into public.companies(id,canonical_name,record_status) values('b2190000-0000-4000-8000-000000000001','QA current','active'),('b2190000-0000-4000-8000-000000000002','QA expired','active'),('b2190000-0000-4000-8000-000000000003','QA future','active');
insert into public.company_members(company_id,user_id,member_role,permissions,membership_status,verification_status,is_current,start_date,end_date) values
('b2190000-0000-4000-8000-000000000001','a2190000-0000-4000-8000-000000000001','owner','{}','active','approved',true,current_date,current_date),
('b2190000-0000-4000-8000-000000000002','a2190000-0000-4000-8000-000000000001','owner','{}','active','approved',true,current_date-3,current_date-1),
('b2190000-0000-4000-8000-000000000003','a2190000-0000-4000-8000-000000000001','owner','{}','active','approved',true,current_date+1,null);
create temp table qa_dates(test text,passed boolean); grant select,insert on qa_dates to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2190000-0000-4000-8000-000000000001',true);
insert into qa_dates values
('inclusive current dates',public.company_has_permission('b2190000-0000-4000-8000-000000000001','products.manage')),
('expired owner denied',not public.company_has_permission('b2190000-0000-4000-8000-000000000002','products.manage')),
('future owner denied',not public.company_has_permission('b2190000-0000-4000-8000-000000000003','products.manage')),
('current workspace visible',exists(select 1 from public.get_my_company_workspaces() where company_id='b2190000-0000-4000-8000-000000000001')),
('expired workspace hidden',not exists(select 1 from public.get_my_company_workspaces() where company_id='b2190000-0000-4000-8000-000000000002')),
('future workspace hidden',not exists(select 1 from public.get_my_company_workspaces() where company_id='b2190000-0000-4000-8000-000000000003'));
reset role;
select * from qa_dates;
do $qa$ begin if (select count(*) from qa_dates)<>6 or exists(select 1 from qa_dates where passed is not true) then raise exception 'Membership date QA failed';end if;end;$qa$;
rollback;
