-- STAGING ONLY. Requires the workspace closure migration and its prerequisites.
-- Disposable deterministic fixtures; conflict aborts, all changes roll back.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at) values
('a2110000-0000-4000-8000-000000000001','vcfinal-owner@example.invalid','authenticated','authenticated',now()),
('a2110000-0000-4000-8000-000000000002','vcfinal-customer@example.invalid','authenticated','authenticated',now()),
('a2110000-0000-4000-8000-000000000003','vcfinal-former@example.invalid','authenticated','authenticated',now());
insert into public.profiles(id,email,full_name,account_status,primary_role)
select id,email,'Final QA','active',case when id='a2110000-0000-4000-8000-000000000002' then 'user'::public.account_role else 'company'::public.account_role end from auth.users where email in ('vcfinal-owner@example.invalid','vcfinal-customer@example.invalid','vcfinal-former@example.invalid') on conflict(id) do update set account_status='active',primary_role=excluded.primary_role;
insert into public.companies(id,canonical_name,verification_status,is_published,record_status) values
('b2110000-0000-4000-8000-000000000001','Final QA A','approved',true,'active'),('b2110000-0000-4000-8000-000000000002','Final QA B','approved',true,'active');
insert into public.company_members(company_id,user_id,member_role,permissions,membership_status,verification_status,is_current) values
('b2110000-0000-4000-8000-000000000001','a2110000-0000-4000-8000-000000000001','owner','{}','active','approved',true),
('b2110000-0000-4000-8000-000000000001','a2110000-0000-4000-8000-000000000003','employee','{products.manage}','active','approved',false);
insert into public.products(id,company_id,slug,product_name,category) values
('c2110000-0000-4000-8000-000000000001','b2110000-0000-4000-8000-000000000001','vcfinal-qa-a','Synthetic A','Medicines'),
('c2110000-0000-4000-8000-000000000002','b2110000-0000-4000-8000-000000000002','vcfinal-qa-b','Synthetic B','Medicines');
insert into public.registration_profile_details(user_id,category_details) values('a2110000-0000-4000-8000-000000000002','{"city":"Faisalabad"}') on conflict(user_id) do update set category_details=excluded.category_details;
create temp table closure_qa(test text,passed boolean);
grant select,insert on closure_qa to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2110000-0000-4000-8000-000000000001',true);
insert into closure_qa values ('inventory insert revision',public.save_company_product_inventory('b2110000-0000-4000-8000-000000000001','c2110000-0000-4000-8000-000000000001',30,'pack',0)=1);
insert into closure_qa values ('inventory update revision',public.save_company_product_inventory('b2110000-0000-4000-8000-000000000001','c2110000-0000-4000-8000-000000000001',20,'pack',1)=2);
insert into closure_qa values ('stock saved',exists(select 1 from public.company_product_inventory where product_id='c2110000-0000-4000-8000-000000000001' and quantity=20));
do $qa$ begin
 begin perform public.save_company_product_inventory('b2110000-0000-4000-8000-000000000001','c2110000-0000-4000-8000-000000000001',1,'pack',1); insert into closure_qa values('stale revision denied',false); exception when serialization_failure then insert into closure_qa values('stale revision denied',true); end;
 begin perform public.save_company_product_inventory('b2110000-0000-4000-8000-000000000001','c2110000-0000-4000-8000-000000000002',1,'pack',0); insert into closure_qa values('cross-company product denied',false); exception when insufficient_privilege then insert into closure_qa values('cross-company product denied',true); end;
 begin perform public.save_customer_preferences('Pet Owner','Dogs'); insert into closure_qa values('provider cannot change customer registration',false); exception when insufficient_privilege then insert into closure_qa values('provider cannot change customer registration',true); end;
end;$qa$;
select set_config('request.jwt.claim.sub','a2110000-0000-4000-8000-000000000002',true);
select public.save_customer_preferences('Pet Owner','Dogs');
insert into closure_qa values ('customer preferences preserve city',exists(select 1 from public.registration_profile_details where user_id=auth.uid() and category_details->>'city'='Faisalabad' and category_details->>'customer_type'='Pet Owner'));
insert into public.customer_locations(user_id,latitude,longitude) values(auth.uid(),31.40000,73.10000);
insert into public.clinical_animals(owner_id,name,species,breed) values(auth.uid(),'Synthetic animal','Dog','');
insert into closure_qa values ('customer location saved',exists(select 1 from public.customer_locations where user_id=auth.uid())),('customer animal saved',exists(select 1 from public.clinical_animals where owner_id=auth.uid())),('customer inventory private',not exists(select 1 from public.company_product_inventory));
select set_config('request.jwt.claim.sub','a2110000-0000-4000-8000-000000000003',true);
insert into closure_qa values ('former member inventory private',not exists(select 1 from public.company_product_inventory)),('former member cannot see animals',not exists(select 1 from public.clinical_animals));
reset role;
select set_config('request.jwt.claim.sub','',true);
set local role anon;
insert into closure_qa values ('anon inventory no select grant',not has_table_privilege('anon','public.company_product_inventory','SELECT')),('anon inventory no RPC grant',not has_function_privilege('anon','public.save_company_product_inventory(uuid,uuid,integer,text,integer)','EXECUTE'));
reset role;
select * from closure_qa order by test;
do $qa$ begin if (select count(*) from closure_qa)<>14 or exists(select 1 from closure_qa where passed is not true) then raise exception 'Workspace closure SQL QA failed';end if;end;$qa$;
rollback;
