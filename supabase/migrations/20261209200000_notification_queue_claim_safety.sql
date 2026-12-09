-- VC-MASTER-013-A E08: token-scoped appointment notification acknowledgements.
-- Existing rows, IDs, statuses and legacy worker signatures are preserved.
begin;
alter table public.appointment_notification_outbox
 add column if not exists claim_token uuid,
 add column if not exists first_attempt_at timestamptz;
-- Conservative retry origin for old attempts; never silently reopen a stale delivery.
update public.appointment_notification_outbox
 set first_attempt_at=created_at
 where attempts>0 and first_attempt_at is null;
create index if not exists vc_appointment_queue_due_idx
 on public.appointment_notification_outbox(available_at,id)
 where delivery_status in ('pending','processing');

-- Preserve legacy workers during a rolling release, but fence them away from v2 claims.
create or replace function public.claim_appointment_notification_batch(p_limit integer default 25)
returns setof public.appointment_notification_outbox
language plpgsql security invoker set search_path='' as $fn$
begin
 return query with candidates as (
  select n.id from public.appointment_notification_outbox n
  where n.claim_token is null and n.available_at<=now() and n.attempts<8
    and (n.first_attempt_at is null or n.first_attempt_at>now()-interval '20 hours')
    and (n.delivery_status='pending' or (n.delivery_status='processing' and n.locked_at<now()-interval '15 minutes'))
  order by n.created_at,n.id for update skip locked limit greatest(1,least(coalesce(p_limit,25),50))
 ) update public.appointment_notification_outbox n set delivery_status='processing',attempts=n.attempts+1,
  locked_at=now(),first_attempt_at=coalesce(n.first_attempt_at,now()),updated_at=now()
 from candidates c where n.id=c.id returning n.*;
end;$fn$;
create or replace function public.finish_appointment_notification(p_id uuid,p_provider_message_id text default null,p_error text default null)
returns void language plpgsql security invoker set search_path='' as $fn$
begin
 update public.appointment_notification_outbox set
  delivery_status=case when p_error is null then 'sent' when attempts>=8 then 'failed' else 'pending' end,
  sent_at=case when p_error is null then now() else sent_at end,
  provider_message_id=case when p_error is null then left(p_provider_message_id,200) else provider_message_id end,
  available_at=case when p_error is not null then now()+make_interval(secs=>least(3600,30*(2^least(attempts,7))::integer)) else available_at end,
  locked_at=null,last_error=left(p_error,500),updated_at=now()
 where id=p_id and delivery_status='processing' and claim_token is null;
end;$fn$;

create or replace function public.claim_appointment_notification_batch_v2(p_limit integer default 5)
returns setof public.appointment_notification_outbox
language plpgsql security invoker set search_path='' as $fn$
begin
 -- An uncertain provider outcome outside the retry window requires manual reconciliation.
 update public.appointment_notification_outbox set delivery_status='failed',claim_token=null,locked_at=null,
  last_error='Retry limit or window exceeded; reconcile provider before retry',updated_at=now()
 where (delivery_status='pending' or (delivery_status='processing' and (locked_at is null or locked_at<now()-interval '15 minutes')))
   and (attempts>=8 or first_attempt_at<=now()-interval '20 hours');
 return query with candidates as (
  select n.id from public.appointment_notification_outbox n
  where n.available_at<=now() and n.attempts<8
   and (n.first_attempt_at is null or n.first_attempt_at>now()-interval '20 hours')
   and (n.delivery_status='pending' or (n.delivery_status='processing' and (n.locked_at is null or n.locked_at<now()-interval '15 minutes')))
  order by n.created_at,n.id for update skip locked limit greatest(1,least(coalesce(p_limit,5),5))
 ) update public.appointment_notification_outbox n set delivery_status='processing',attempts=n.attempts+1,
  claim_token=gen_random_uuid(),locked_at=now(),first_attempt_at=coalesce(n.first_attempt_at,now()),updated_at=now()
 from candidates c where n.id=c.id returning n.*;
end;$fn$;
create or replace function public.finish_appointment_notification_v2(p_id uuid,p_claim_token uuid,p_provider_message_id text default null,p_error text default null,p_permanent boolean default false)
returns boolean language plpgsql security invoker set search_path='' as $fn$
begin
 if p_claim_token is null then return false; end if;
 if p_error is null and nullif(btrim(p_provider_message_id),'') is null then raise exception 'Provider acceptance reference required'; end if;
 update public.appointment_notification_outbox set
  delivery_status=case when p_error is null then 'sent' when p_permanent or attempts>=8 or first_attempt_at<=now()-interval '20 hours' then 'failed' else 'pending' end,
  sent_at=case when p_error is null then now() else sent_at end,
  provider_message_id=case when p_error is null then left(p_provider_message_id,200) else provider_message_id end,
  available_at=case when p_error is not null then now()+make_interval(secs=>least(3600,30*(2^least(attempts,7))::integer)) else available_at end,
  claim_token=null,locked_at=null,last_error=left(p_error,500),updated_at=now()
 where id=p_id and delivery_status='processing' and claim_token=p_claim_token;
 return found;
end;$fn$;
revoke all on function public.claim_appointment_notification_batch(integer),public.finish_appointment_notification(uuid,text,text),public.claim_appointment_notification_batch_v2(integer),public.finish_appointment_notification_v2(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.claim_appointment_notification_batch(integer),public.finish_appointment_notification(uuid,text,text),public.claim_appointment_notification_batch_v2(integer),public.finish_appointment_notification_v2(uuid,uuid,text,text,boolean) to service_role;
notify pgrst,'reload schema';
commit;
