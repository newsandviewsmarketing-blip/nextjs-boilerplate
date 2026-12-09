-- STAGING ONLY after full workspace and enterprise migrations. Rollback-only; never run in production.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at) values
('a2130000-0000-4000-8000-000000000001','enterprise-owner@example.invalid','authenticated','authenticated',now()),
('a2130000-0000-4000-8000-000000000002','enterprise-customer@example.invalid','authenticated','authenticated',now()),
('a2130000-0000-4000-8000-000000000003','enterprise-unverified@example.invalid','authenticated','authenticated',null);
insert into public.profiles(id,email,full_name,account_status,primary_role)
select id,email,'Synthetic QA','active',case when id='a2130000-0000-4000-8000-000000000001' then 'company'::public.account_role else 'user'::public.account_role end from auth.users where id in ('a2130000-0000-4000-8000-000000000001','a2130000-0000-4000-8000-000000000002','a2130000-0000-4000-8000-000000000003') on conflict(id) do update set account_status='active',primary_role=excluded.primary_role;
insert into public.companies(id,canonical_name,verification_status,is_published) values ('b2130000-0000-4000-8000-000000000001','Enterprise QA A','approved',true);
insert into public.company_members(company_id,user_id,member_role,permissions,membership_status,verification_status,is_current) values ('b2130000-0000-4000-8000-000000000001','a2130000-0000-4000-8000-000000000001','owner','{}','active','approved',true);
insert into public.products(id,company_id,slug,product_name,category) values ('c2130000-0000-4000-8000-000000000001','b2130000-0000-4000-8000-000000000001','enterprise-qa-stock','Synthetic equipment','Equipment');
insert into public.registration_profile_details(user_id,category_details) values ('a2130000-0000-4000-8000-000000000001','{"company_name":"Original QA Company"}') on conflict(user_id) do update set category_details=excluded.category_details;
create temp table enterprise_qa(test text,passed boolean); grant select,insert on enterprise_qa to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2130000-0000-4000-8000-000000000001',true);
select public.save_customer_workspace_preferences('Pet Owner','Dogs');
insert into enterprise_qa values ('company owner can use separate customer preferences',exists(select 1 from public.customer_workspace_preferences where user_id=auth.uid() and customer_type='Pet Owner')),('company registration preserved',exists(select 1 from public.registration_profile_details where user_id=auth.uid() and category_details='{"company_name":"Original QA Company"}'::jsonb)),('navigation role preserved',exists(select 1 from public.profiles where id=auth.uid() and primary_role='company'));
select public.save_company_product_inventory('b2130000-0000-4000-8000-000000000001','c2130000-0000-4000-8000-000000000001',10,'unit',0);
select public.save_company_product_inventory('b2130000-0000-4000-8000-000000000001','c2130000-0000-4000-8000-000000000001',6,'unit',1);
insert into enterprise_qa values ('two history rows', (select count(*) from public.company_inventory_count_history where product_id='c2130000-0000-4000-8000-000000000001')=2),('history preserves old and new count',exists(select 1 from public.company_inventory_count_history where product_id='c2130000-0000-4000-8000-000000000001' and previous_quantity=10 and quantity=6 and revision=2)),('direct history update denied',not has_table_privilege('authenticated','public.company_inventory_count_history','UPDATE'));
select set_config('request.jwt.claim.sub','a2130000-0000-4000-8000-000000000002',true);
insert into enterprise_qa values ('other customer cannot see preferences',not exists(select 1 from public.customer_workspace_preferences where user_id='a2130000-0000-4000-8000-000000000001')),('other customer cannot see inventory history',not exists(select 1 from public.company_inventory_count_history where product_id='c2130000-0000-4000-8000-000000000001'));
select set_config('request.jwt.claim.sub','a2130000-0000-4000-8000-000000000003',true);
do $qa$ begin begin perform public.save_customer_workspace_preferences('Pet Owner','Dogs'); insert into enterprise_qa values('unverified user denied',false); exception when insufficient_privilege then insert into enterprise_qa values('unverified user denied',true);end;end;$qa$;
reset role;
set local role anon;
insert into enterprise_qa values ('anonymous preference table private',not has_table_privilege('anon','public.customer_workspace_preferences','SELECT')),('anonymous stock history private',not has_table_privilege('anon','public.company_inventory_count_history','SELECT')),('anonymous preference RPC denied',not has_function_privilege('anon','public.save_customer_workspace_preferences(text,text)','EXECUTE'));
reset role;
select * from enterprise_qa order by test;
do $qa$ begin if (select count(*) from enterprise_qa)<>12 or exists(select 1 from enterprise_qa where passed is not true) then raise exception 'Enterprise QA failed';end if;end;$qa$;
rollback;
