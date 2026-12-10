-- Isolated staging only; rollback; synthetic identities.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at) values
('a2200000-0000-4000-8000-000000000001','qa-active-admin@example.invalid','authenticated','authenticated',now()),
('a2200000-0000-4000-8000-000000000002','qa-suspended-admin@example.invalid','authenticated','authenticated',now()),
('a2200000-0000-4000-8000-000000000003','qa-grant@example.invalid','authenticated','authenticated',now());
insert into public.profiles(id,email,full_name,account_status,primary_role)
select id,email,'Synthetic permissions QA','active','user'::public.account_role from auth.users where id in ('a2200000-0000-4000-8000-000000000001','a2200000-0000-4000-8000-000000000002','a2200000-0000-4000-8000-000000000003') on conflict(id) do update set account_status='active';
insert into public.user_roles(user_id,role) values
('a2200000-0000-4000-8000-000000000001','super_admin'),
('a2200000-0000-4000-8000-000000000002','super_admin') on conflict do nothing;
update public.profiles set account_status='suspended' where id='a2200000-0000-4000-8000-000000000002';
insert into public.admin_user_permissions(user_id,granted_permissions,revoked_permissions) values
('a2200000-0000-4000-8000-000000000001','{}','{products.manage}'),
('a2200000-0000-4000-8000-000000000002','{profiles.review}','{}'),
('a2200000-0000-4000-8000-000000000003','{profiles.review}','{}') on conflict(user_id) do update set granted_permissions=excluded.granted_permissions,revoked_permissions=excluded.revoked_permissions;
create temp table qa_permissions(test text,passed boolean);
grant select,insert on qa_permissions to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2200000-0000-4000-8000-000000000001',true);
insert into qa_permissions values ('active administrator can review',public.has_admin_permission('profiles.review')),('explicit revoke still wins',not public.has_admin_permission('products.manage'));
select set_config('request.jwt.claim.sub','a2200000-0000-4000-8000-000000000002',true);
insert into qa_permissions values ('suspended administrator cannot review',not public.has_admin_permission('profiles.review')),('suspended administrator loses role permission',not public.has_admin_permission('users.manage'));
select set_config('request.jwt.claim.sub','a2200000-0000-4000-8000-000000000003',true);
insert into qa_permissions values ('active individually granted reviewer retained',public.has_admin_permission('profiles.review')),('ungranted permission denied',not public.has_admin_permission('users.manage'));
reset role;
insert into qa_permissions values ('no account denied',not public.has_admin_permission('profiles.review',null)),('membership start and end guard preserved',position('cm.start_date' in pg_get_functiondef('public.company_has_permission(uuid,text)'::regprocedure))>0 and position('cm.end_date' in pg_get_functiondef('public.company_has_permission(uuid,text)'::regprocedure))>0);
select * from qa_permissions order by test;
do $qa$ begin if (select count(*) from qa_permissions)<>8 or exists(select 1 from qa_permissions where passed is not true) then raise exception 'Permission contract QA failed'; end if; end;$qa$;
rollback;
