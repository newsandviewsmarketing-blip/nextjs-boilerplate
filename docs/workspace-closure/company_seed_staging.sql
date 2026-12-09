-- Persistent synthetic browser fixtures. STAGING ONLY via tools/run_staging.py seed.
-- First create five unique test users through Supabase Auth in the staging project.
-- Reserved addresses below are for password-based tests only; no email will be sent.
begin;
do $seed$
declare owner_id uuid; editor_id uuid; customer_id uuid; former_id uuid; admin_id uuid;
 a_id uuid:='d2100000-0000-4000-8000-000000000001';
 b_id uuid:='d2100000-0000-4000-8000-000000000002';
begin
 select id into strict owner_id from auth.users where email='vc021-browser-owner@example.invalid';
 select id into strict editor_id from auth.users where email='vc021-browser-editor@example.invalid';
 select id into strict customer_id from auth.users where email='vc021-browser-customer@example.invalid';
 select id into strict former_id from auth.users where email='vc021-browser-former@example.invalid';
 select id into strict admin_id from auth.users where email='vc021-browser-admin@example.invalid';
 if (select count(distinct x) from unnest(array[owner_id,editor_id,customer_id,former_id,admin_id]) x)<>5 then raise exception 'Five distinct synthetic users required'; end if;
 if exists(select 1 from public.company_members where user_id=any(array[owner_id,editor_id,customer_id,former_id,admin_id])) then raise exception 'Synthetic users already have memberships; inspect instead of overwriting'; end if;
 if exists(select 1 from public.companies where id in (a_id,b_id) or canonical_name in ('VC021 Browser QA A','VC021 Browser QA B')) then raise exception 'Fixtures already exist; inspect rather than overwrite'; end if;
 insert into public.profiles(id,email,full_name,account_status)
 select id,email,'VC021 browser test','active' from auth.users where id=any(array[owner_id,editor_id,customer_id,former_id,admin_id])
 on conflict(id) do nothing;
 if (select count(*) from public.profiles where id=any(array[owner_id,editor_id,customer_id,former_id,admin_id]) and account_status='active')<>5 then raise exception 'Synthetic profiles not active'; end if;
 insert into public.companies(id,canonical_name,verification_status,is_published,record_status)
 values(a_id,'VC021 Browser QA A','approved',true,'active'),(b_id,'VC021 Browser QA B','approved',true,'active');
 insert into public.company_members(company_id,user_id,member_role,permissions,membership_status,verification_status,is_current)
 values(a_id,owner_id,'owner','{}','active','approved',true),
 (a_id,editor_id,'employee','{products.manage}','active','approved',true),
 (a_id,former_id,'employee','{company.manage}','active','approved',false);
 insert into public.user_roles(user_id,role) values(admin_id,'super_admin') on conflict do nothing;
 insert into public.company_private_contacts(company_id,full_name,email,is_public)
 values(a_id,'VC021 Synthetic Leadership','private@example.invalid',true);
end $seed$;
commit;
-- No password, actual customer data, or production record is stored here.
