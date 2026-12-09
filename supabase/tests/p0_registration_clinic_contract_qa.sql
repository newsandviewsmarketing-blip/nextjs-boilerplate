-- Staging only. Synthetic data, transaction rollback. Never execute in production.
begin;
insert into auth.users(id,email,aud,role,email_confirmed_at) values ('a2170000-0000-4000-8000-000000000001','vc-registration-unverified@example.invalid','authenticated','authenticated',null),('a2170000-0000-4000-8000-000000000002','vc-registration-verified@example.invalid','authenticated','authenticated',now());
insert into public.profiles(id,email,full_name,account_status,primary_role) select id,email,'Synthetic QA','active','user'::public.account_role from auth.users where id in ('a2170000-0000-4000-8000-000000000001','a2170000-0000-4000-8000-000000000002') on conflict(id) do update set account_status='active';
create temp table qa_reg(test text,passed boolean);grant select,insert on qa_reg to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','a2170000-0000-4000-8000-000000000001',true);
do $qa$ begin begin perform public.complete_registration_submission();insert into qa_reg values('unverified account blocked',false);exception when insufficient_privilege then insert into qa_reg values('unverified account blocked',sqlerrm='Verified active account required');end;end;$qa$;
select set_config('request.jwt.claim.sub','a2170000-0000-4000-8000-000000000002',true);
do $qa$ begin begin perform public.complete_registration_submission();insert into qa_reg values('verified account still requires documents',false);exception when raise_exception then insert into qa_reg values('verified account still requires documents',sqlerrm like 'Required document is missing:%');end;end;$qa$;
reset role;
update public.profiles set account_status='suspended' where id='a2170000-0000-4000-8000-000000000002';
set local role authenticated;
do $qa$ begin begin perform public.complete_registration_submission();insert into qa_reg values('suspended account blocked',false);exception when insufficient_privilege then insert into qa_reg values('suspended account blocked',sqlerrm='Verified active account required');end;end;$qa$;
reset role;
select * from qa_reg;
do $qa$ begin if (select count(*) from qa_reg)<>3 or exists(select 1 from qa_reg where passed is not true) then raise exception 'Registration guard QA failed';end if;end;$qa$;
rollback;
