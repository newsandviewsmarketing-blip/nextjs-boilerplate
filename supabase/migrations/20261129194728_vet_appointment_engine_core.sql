begin;

-- Provider-wide appointment calendar. Legacy clinic requests remain the
-- customer-facing request record; this table is the canonical confirmed slot.
alter table public.clinic_appointment_requests
  add column if not exists assigned_veterinarian_id uuid references public.profiles(id) on delete set null;
alter table public.clinic_appointment_requests
  add column if not exists idempotency_key uuid;
create unique index if not exists clinic_appointment_request_idempotency_idx
  on public.clinic_appointment_requests(requester_id,idempotency_key);
alter table public.clinic_availability
  add column if not exists appointment_capacity integer not null default 1 check (appointment_capacity between 1 and 100);
alter table public.clinic_schedule_exceptions
  add column if not exists appointment_capacity integer check (appointment_capacity between 1 and 100);

create table if not exists public.vet_appointments (
  id uuid primary key default gen_random_uuid(),
  clinic_request_id uuid unique references public.clinic_appointment_requests(id) on delete cascade,
  clinic_id uuid references public.clinics(id) on delete cascade,
  requester_id uuid references public.profiles(id) on delete set null,
  veterinarian_user_id uuid not null references public.profiles(id) on delete restrict,
  service_id uuid references public.service_catalog(id) on delete set null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null default 'Asia/Karachi',
  status text not null default 'scheduled' check (status in ('requested','scheduled','completed','cancelled','declined')),
  duration_minutes integer not null check (duration_minutes between 5 and 1440),
  fee_pkr numeric(12,2) not null default 0 check (fee_pkr >= 0),
  booking_mode text not null default 'clinic' check (booking_mode in ('clinic','online','home_visit','farm_visit')),
  contact_name text,
  contact_email text,
  contact_phone text,
  animal_species text,
  reason text,
  idempotency_key uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vet_appointments_positive_range check (ends_at > starts_at),
  constraint vet_appointments_source_check check ((clinic_request_id is null and clinic_id is null) or (clinic_request_id is not null and clinic_id is not null)),
  constraint vet_appointments_contact_length check (char_length(coalesce(reason,'')) <= 2000 and char_length(coalesce(contact_name,'')) <= 160)
);

create index if not exists vet_appointments_provider_time_idx
  on public.vet_appointments(veterinarian_user_id, starts_at, ends_at)
  where status = 'scheduled';
create index if not exists vet_appointments_requester_time_idx
  on public.vet_appointments(requester_id, starts_at desc);
create index if not exists vet_appointments_clinic_time_idx
  on public.vet_appointments(clinic_id, starts_at desc);
create unique index if not exists vet_appointments_idempotency_key_idx
  on public.vet_appointments(requester_id, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.veterinarian_appointment_availability (
  veterinarian_user_id uuid not null references public.profiles(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_open boolean not null default false,
  opens_at time,
  closes_at time,
  break_start time,
  break_end time,
  appointment_enabled boolean not null default false,
  slot_minutes integer not null default 30 check (slot_minutes between 5 and 240),
  updated_at timestamptz not null default now(),
  primary key (veterinarian_user_id, day_of_week),
  check (not is_open or (opens_at is not null and closes_at is not null and opens_at < closes_at)),
  check ((break_start is null and break_end is null) or (break_start is not null and break_end is not null and break_start < break_end))
);
alter table public.veterinarian_appointment_availability enable row level security;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon,authenticated;
create or replace function private.vet_appointment_opted_in(p_user_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.consultation_preferences cp where cp.user_id=p_user_id and cp.enabled and cp.appointment)
$$;
revoke all on function private.vet_appointment_opted_in(uuid) from public;
grant execute on function private.vet_appointment_opted_in(uuid) to anon,authenticated;
create or replace view public.public_veterinarian_appointment_offers with (security_barrier=true) as
  select cp.user_id,cp.fee_pkr
    from public.consultation_preferences cp
    join public.public_veterinarians v on v.user_id=cp.user_id
   where cp.enabled and cp.appointment;
revoke all on public.public_veterinarian_appointment_offers from public,authenticated,anon;
grant select on public.public_veterinarian_appointment_offers to anon,authenticated;
revoke all on public.veterinarian_appointment_availability from public,anon,authenticated;
grant select on public.veterinarian_appointment_availability to anon,authenticated;
grant insert,update,delete on public.veterinarian_appointment_availability to authenticated;
create policy veterinarian_appointment_availability_public_read on public.veterinarian_appointment_availability
  for select to anon,authenticated using (
    appointment_enabled and is_open and exists (
      select 1 from public.public_veterinarians v where v.user_id=veterinarian_user_id
    ) and private.vet_appointment_opted_in(veterinarian_user_id)
  );
create policy veterinarian_appointment_availability_owner_read on public.veterinarian_appointment_availability
  for select to authenticated using ((select auth.uid())=veterinarian_user_id);
create policy veterinarian_appointment_availability_owner_insert on public.veterinarian_appointment_availability
  for insert to authenticated with check (
    (select auth.uid())=veterinarian_user_id and exists(select 1 from public.public_veterinarians v where v.user_id=veterinarian_user_id)
  );
create policy veterinarian_appointment_availability_owner_update on public.veterinarian_appointment_availability
  for update to authenticated using ((select auth.uid())=veterinarian_user_id)
  with check ((select auth.uid())=veterinarian_user_id and exists(select 1 from public.public_veterinarians v where v.user_id=veterinarian_user_id));
create policy veterinarian_appointment_availability_owner_delete on public.veterinarian_appointment_availability
  for delete to authenticated using ((select auth.uid())=veterinarian_user_id);

create table if not exists public.veterinarian_appointment_exceptions (
  id uuid primary key default gen_random_uuid(),
  veterinarian_user_id uuid not null references public.profiles(id) on delete cascade,
  exception_date date not null,
  is_closed boolean not null default true,
  opens_at time,
  closes_at time,
  appointment_enabled boolean not null default false,
  reason text,
  unique(veterinarian_user_id,exception_date),
  check (is_closed or (opens_at is not null and closes_at is not null and opens_at < closes_at)),
  check (not is_closed or appointment_enabled=false),
  check (reason is null or char_length(reason)<=160)
);
alter table public.veterinarian_appointment_exceptions enable row level security;
revoke all on public.veterinarian_appointment_exceptions from public,anon,authenticated;
grant select (veterinarian_user_id,exception_date,is_closed,opens_at,closes_at,appointment_enabled) on public.veterinarian_appointment_exceptions to anon;
grant select on public.veterinarian_appointment_exceptions to authenticated;
grant insert,update,delete on public.veterinarian_appointment_exceptions to authenticated;
create policy veterinarian_appointment_exceptions_public_read on public.veterinarian_appointment_exceptions
  for select to anon,authenticated using (
    exists(select 1 from public.public_veterinarians v where v.user_id=veterinarian_user_id)
    and private.vet_appointment_opted_in(veterinarian_user_id)
  );
create policy veterinarian_appointment_exceptions_owner_manage on public.veterinarian_appointment_exceptions
  for all to authenticated using ((select auth.uid())=veterinarian_user_id)
  with check ((select auth.uid())=veterinarian_user_id and exists(select 1 from public.public_veterinarians v where v.user_id=veterinarian_user_id));

alter table public.vet_appointments enable row level security;
revoke all on public.vet_appointments from public, anon, authenticated;
grant select on public.vet_appointments to authenticated;
create policy vet_appointments_participant_read on public.vet_appointments
  for select to authenticated
  using (
    (select auth.uid()) = requester_id
    or (select auth.uid()) = veterinarian_user_id
    or public.can_manage_clinic(clinic_id)
    or public.has_admin_permission('clinics.manage')
  );
create trigger vet_appointments_set_updated_at
  before update on public.vet_appointments
  for each row execute function public.set_updated_at();

create table if not exists public.appointment_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references public.vet_appointments(id) on delete cascade,
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  recipient_email text not null check (char_length(recipient_email)<=254),
  event_type text not null check (event_type in ('request_received','appointment_confirmed','appointment_declined','appointment_cancelled','appointment_completed','appointment_rescheduled')),
  idempotency_key text not null unique,
  subject text not null,
  body_text text not null,
  delivery_status text not null default 'pending' check (delivery_status in ('pending','processing','sent','failed')),
  attempts integer not null default 0 check (attempts between 0 and 20),
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.appointment_notification_outbox enable row level security;
revoke all on public.appointment_notification_outbox from public,anon,authenticated;
grant select,insert,update,delete on public.appointment_notification_outbox to service_role;

create or replace function public.enqueue_appointment_notification(p_appointment_id uuid,p_recipient_id uuid,p_event_type text,p_event_ref text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_subject text;
  v_body text;
begin
  if p_recipient_id is null then return; end if;
  select u.email into v_email from auth.users u where u.id=p_recipient_id;
  if nullif(btrim(v_email),'') is null then return; end if;
  v_subject:=case p_event_type
    when 'request_received' then 'New VetConnect appointment request'
    when 'appointment_confirmed' then 'VetConnect appointment confirmed'
    when 'appointment_declined' then 'VetConnect appointment update'
    when 'appointment_cancelled' then 'VetConnect appointment cancelled'
    when 'appointment_rescheduled' then 'VetConnect appointment time changed'
    else 'VetConnect appointment completed' end;
  v_body:=case p_event_type
    when 'request_received' then 'A customer sent you an appointment request. Sign in to review and respond.'
    when 'appointment_confirmed' then 'Your veterinarian confirmed the appointment. Sign in to view the time and details.'
    when 'appointment_declined' then 'The veterinarian declined the appointment request. Sign in to review your appointments.'
    when 'appointment_cancelled' then 'An appointment was cancelled. Sign in to review your appointment workspace.'
    when 'appointment_rescheduled' then 'The clinic or veterinarian changed the appointment time. Sign in to review the updated time.'
    else 'Your veterinarian marked the appointment completed. Sign in to view your appointment history.' end;
  insert into public.appointment_notification_outbox(
    appointment_id,recipient_profile_id,recipient_email,event_type,idempotency_key,subject,body_text
  ) values (
    p_appointment_id,p_recipient_id,v_email,p_event_type,
    p_appointment_id::text||':'||p_recipient_id::text||':'||p_event_type||':'||coalesce(p_event_ref,''),v_subject,v_body
  ) on conflict (idempotency_key) do nothing;
end;
$$;
revoke all on function public.enqueue_appointment_notification(uuid,uuid,text,text) from public,anon,authenticated,service_role;

create or replace function public.notify_vet_appointment_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid:=auth.uid();
begin
  if tg_op='INSERT' then
    if new.status='requested' then
      perform public.enqueue_appointment_notification(new.id,new.veterinarian_user_id,'request_received');
    elsif new.status='scheduled' then
      perform public.enqueue_appointment_notification(new.id,new.requester_id,'appointment_confirmed');
    end if;
    return new;
  end if;
  if old.status is not distinct from new.status then
    if new.status='scheduled' and (old.starts_at is distinct from new.starts_at or old.ends_at is distinct from new.ends_at) then
      perform public.enqueue_appointment_notification(new.id,new.requester_id,'appointment_rescheduled',new.updated_at::text);
    end if;
    return new;
  end if;
  if new.status='scheduled' then
    perform public.enqueue_appointment_notification(new.id,new.requester_id,'appointment_confirmed');
  elsif new.status='declined' then
    perform public.enqueue_appointment_notification(new.id,new.requester_id,'appointment_declined');
  elsif new.status='completed' then
    perform public.enqueue_appointment_notification(new.id,new.requester_id,'appointment_completed');
  elsif new.status='cancelled' then
    if v_actor is not distinct from new.requester_id then
      perform public.enqueue_appointment_notification(new.id,new.veterinarian_user_id,'appointment_cancelled');
    else
      perform public.enqueue_appointment_notification(new.id,new.requester_id,'appointment_cancelled');
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.notify_vet_appointment_change() from public,anon,authenticated,service_role;
create trigger vet_appointments_notify_change
  after insert or update of status,starts_at,ends_at on public.vet_appointments
  for each row execute function public.notify_vet_appointment_change();

create table if not exists public.vet_appointment_events (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references public.vet_appointments(id) on delete cascade,
  actor_profile_id uuid references public.profiles(id) on delete set null,
  event_type text not null check (event_type in ('request_created','appointment_confirmed','appointment_declined','appointment_cancelled','appointment_completed','appointment_rescheduled','status_changed')),
  previous_status text,
  current_status text not null,
  previous_starts_at timestamptz,
  current_starts_at timestamptz not null,
  previous_ends_at timestamptz,
  current_ends_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists vet_appointment_events_appointment_idx
  on public.vet_appointment_events(appointment_id,created_at,id);
alter table public.vet_appointment_events enable row level security;
revoke all on public.vet_appointment_events from public,anon,authenticated;
grant select on public.vet_appointment_events to authenticated;
create policy vet_appointment_events_participant_read on public.vet_appointment_events
  for select to authenticated using (exists(select 1 from public.vet_appointments a where a.id=appointment_id and (
    a.requester_id=(select auth.uid()) or a.veterinarian_user_id=(select auth.uid())
    or public.can_manage_clinic(a.clinic_id) or public.has_admin_permission('clinics.manage')
  )));
create or replace function public.log_vet_appointment_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_event text;
begin
  if tg_op='INSERT' then
    v_event:=case when new.status='requested' then 'request_created' else 'appointment_confirmed' end;
    insert into public.vet_appointment_events(appointment_id,actor_profile_id,event_type,current_status,current_starts_at,current_ends_at)
    values(new.id,auth.uid(),v_event,new.status,new.starts_at,new.ends_at);
    return new;
  end if;
  if old.status is distinct from new.status then
    v_event:=case new.status when 'scheduled' then 'appointment_confirmed' when 'declined' then 'appointment_declined'
      when 'cancelled' then 'appointment_cancelled' when 'completed' then 'appointment_completed' else 'status_changed' end;
  elsif old.starts_at is distinct from new.starts_at or old.ends_at is distinct from new.ends_at then
    v_event:='appointment_rescheduled';
  else return new;
  end if;
  insert into public.vet_appointment_events(appointment_id,actor_profile_id,event_type,previous_status,current_status,previous_starts_at,current_starts_at,previous_ends_at,current_ends_at)
  values(new.id,auth.uid(),v_event,old.status,new.status,old.starts_at,new.starts_at,old.ends_at,new.ends_at);
  return new;
end;
$$;
revoke all on function public.log_vet_appointment_event() from public,anon,authenticated,service_role;
create trigger vet_appointments_audit_events
  after insert or update of status,starts_at,ends_at on public.vet_appointments
  for each row execute function public.log_vet_appointment_event();

create or replace function public.claim_appointment_notification_batch(p_limit integer default 25)
returns setof public.appointment_notification_outbox
language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
  return query
    with candidates as (
      select n.id from public.appointment_notification_outbox n
       where n.available_at<=now() and n.attempts<8 and
         (n.delivery_status='pending' or (n.delivery_status='processing' and n.locked_at<now()-interval '15 minutes'))
       order by n.created_at,n.id
       for update skip locked
       limit greatest(1,least(coalesce(p_limit,25),50))
    )
    update public.appointment_notification_outbox n
       set delivery_status='processing',attempts=n.attempts+1,locked_at=now(),updated_at=now()
      from candidates c where n.id=c.id
    returning n.*;
end;
$$;

create or replace function public.finish_appointment_notification(p_id uuid,p_provider_message_id text default null,p_error text default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Service role required'; end if;
  if p_error is null then
    update public.appointment_notification_outbox set delivery_status='sent',sent_at=now(),locked_at=null,
      provider_message_id=left(p_provider_message_id,200),last_error=null,updated_at=now()
     where id=p_id and delivery_status='processing';
  else
    update public.appointment_notification_outbox set
      delivery_status=case when attempts>=8 then 'failed' else 'pending' end,
      available_at=now()+make_interval(secs=>least(3600,30*(2^least(attempts,7))::integer)),locked_at=null,
      last_error=left(p_error,500),updated_at=now()
     where id=p_id and delivery_status='processing';
  end if;
end;
$$;
revoke all on function public.claim_appointment_notification_batch(integer) from public,anon,authenticated;
revoke all on function public.finish_appointment_notification(uuid,text,text) from public,anon,authenticated;
grant execute on function public.claim_appointment_notification_batch(integer) to service_role;
grant execute on function public.finish_appointment_notification(uuid,text,text) to service_role;

-- Preserve scheduled legacy clinic records in the unified provider calendar.
-- This is a non-destructive backfill; overlaps are reported and resolved through
-- the appointment workspace rather than dropping historical requests.
insert into public.vet_appointments (
  clinic_request_id, clinic_id, requester_id, veterinarian_user_id, service_id,
  starts_at, ends_at, status, duration_minutes, fee_pkr
)
select a.id, a.clinic_id, a.requester_id, coalesce(a.assigned_veterinarian_id, c.owner_id), a.service_id,
  (a.scheduled_date + a.scheduled_time) at time zone 'Asia/Karachi',
  ((a.scheduled_date + a.scheduled_time) at time zone 'Asia/Karachi') + make_interval(mins => coalesce(cs.duration_minutes, 30)),
  'scheduled', coalesce(cs.duration_minutes, 30), coalesce(cs.fee_min, 0)
from public.clinic_appointment_requests a
join public.clinics c on c.id = a.clinic_id
left join public.clinic_services cs on cs.clinic_id = a.clinic_id and cs.service_id = a.service_id
where a.status = 'scheduled' and a.scheduled_date is not null and a.scheduled_time is not null
on conflict (clinic_request_id) do nothing;

create or replace function public.sync_vet_appointment_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'scheduled' then
    update public.vet_appointments set status = 'scheduled'
      where clinic_request_id = new.id and status <> 'scheduled';
  elsif new.status = 'completed' then
    update public.vet_appointments set status = 'completed'
      where clinic_request_id = new.id and status = 'scheduled';
  elsif new.status = 'declined' then
    update public.vet_appointments set status = 'declined'
      where clinic_request_id = new.id and status = 'scheduled';
  elsif new.status in ('closed','contacted','new') then
    update public.vet_appointments set status = 'cancelled'
      where clinic_request_id = new.id and status = 'scheduled';
  end if;
  return new;
end;
$$;

drop trigger if exists clinic_appointment_sync_vet_calendar on public.clinic_appointment_requests;
create trigger clinic_appointment_sync_vet_calendar
  after update of status on public.clinic_appointment_requests
  for each row when (old.status is distinct from new.status)
  execute function public.sync_vet_appointment_status();

create or replace function public.confirm_clinic_appointment_request(
  p_request_id uuid,
  p_veterinarian_user_id uuid,
  p_scheduled_date date,
  p_scheduled_time time,
  p_fee_pkr numeric default null,
  p_owner_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request public.clinic_appointment_requests%rowtype;
  v_clinic public.clinics%rowtype;
  v_provider uuid;
  v_duration integer;
  v_fee numeric(12,2);
  v_fee_min numeric(12,2);
  v_fee_max numeric(12,2);
  v_start timestamptz;
  v_end timestamptz;
  v_day smallint;
  v_weekly public.clinic_availability%rowtype;
  v_exception record;
  v_is_closed boolean := false;
  v_appointments_enabled boolean := false;
  v_capacity integer := 1;
  v_opens time;
  v_closes time;
  v_break_start time;
  v_break_end time;
  v_24_hours boolean := false;
  v_result uuid;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  if p_request_id is null or p_scheduled_date is null or p_scheduled_time is null then
    raise exception 'Appointment request, date and time are required';
  end if;
  if p_scheduled_date < (now() at time zone 'Asia/Karachi')::date then
    raise exception 'Appointment date must be today or later';
  end if;
  if p_scheduled_date = (now() at time zone 'Asia/Karachi')::date
     and p_scheduled_time <= (now() at time zone 'Asia/Karachi')::time then
    raise exception 'Appointment time must be in the future';
  end if;

  select * into v_request from public.clinic_appointment_requests
   where id = p_request_id for update;
  if not found then raise exception 'Appointment request not found'; end if;
  select * into v_clinic from public.clinics where id = v_request.clinic_id;
  if not found then raise exception 'Clinic not found'; end if;
  if not (
    v_clinic.owner_id = v_actor
    or public.can_manage_clinic(v_clinic.id)
    or public.has_admin_permission('clinics.manage')
  ) then raise exception 'Not authorized to manage this clinic appointment'; end if;
  if v_clinic.verification_status <> 'approved' or not v_clinic.is_published then
    raise exception 'Clinic is not approved for public appointments';
  end if;
  if v_request.status not in ('new','contacted','scheduled') then
    raise exception 'This appointment request is no longer schedulable';
  end if;

  v_provider := coalesce(p_veterinarian_user_id, v_request.assigned_veterinarian_id, v_clinic.owner_id);
  if not exists (select 1 from public.public_veterinarians v where v.user_id = v_provider) then
    raise exception 'Assigned veterinarian is not publicly credential-verified';
  end if;
  if v_provider <> v_clinic.owner_id and not exists (
    select 1 from public.clinic_members cm
     where cm.clinic_id = v_clinic.id and cm.professional_user_id = v_provider
       and cm.membership_status = 'active'
  ) then raise exception 'Assigned veterinarian is not an active clinic professional'; end if;

  if v_request.service_id is not null and not exists (
    select 1 from public.clinic_services cs join public.service_catalog sc on sc.id=cs.service_id
     where cs.clinic_id=v_clinic.id and cs.service_id=v_request.service_id
       and cs.is_active and cs.is_public and cs.booking_enabled and sc.is_active
  ) then raise exception 'Selected service is no longer open for booking'; end if;
  select coalesce(cs.duration_minutes, ca.slot_minutes, 30), coalesce(p_fee_pkr, cs.fee_min, 0), cs.fee_min, cs.fee_max
    into v_duration, v_fee, v_fee_min, v_fee_max
    from public.clinic_availability ca
    left join public.clinic_services cs on cs.clinic_id = ca.clinic_id
      and cs.service_id = v_request.service_id and cs.is_active and cs.is_public and cs.booking_enabled
   where ca.clinic_id = v_clinic.id and ca.day_of_week = extract(dow from p_scheduled_date)::smallint;
  if not found then raise exception 'Clinic appointment hours are not configured for this day'; end if;
  if v_duration < 5 or v_duration > 1440 then raise exception 'Clinic service duration is invalid'; end if;
  if v_fee < 0 then raise exception 'Appointment fee cannot be negative'; end if;
  if (v_fee_min is not null and v_fee < v_fee_min) or (v_fee_max is not null and v_fee > v_fee_max) then
    raise exception 'Appointment fee must remain within the published service range';
  end if;

  select * into v_weekly from public.clinic_availability ca
   where ca.clinic_id = v_clinic.id and ca.day_of_week = extract(dow from p_scheduled_date)::smallint;
  v_24_hours := v_weekly.is_24_hours;
  v_opens := v_weekly.opens_at; v_closes := v_weekly.closes_at;
  v_break_start := v_weekly.break_start; v_break_end := v_weekly.break_end;
  v_appointments_enabled := v_weekly.is_open and v_weekly.appointment_enabled;

  select e.is_closed,e.opens_at,e.closes_at,e.appointment_enabled,e.appointment_capacity into v_exception
    from public.clinic_schedule_exceptions e
   where e.clinic_id=v_clinic.id
     and (e.exception_date=p_scheduled_date or (e.repeat_monthly
       and extract(day from e.exception_date)=extract(day from p_scheduled_date)
       and e.exception_date<=p_scheduled_date and (e.repeat_until is null or p_scheduled_date<=e.repeat_until)))
   order by (e.exception_date=p_scheduled_date) desc,e.exception_date desc limit 1;
  if found then
    v_is_closed := v_exception.is_closed;
    v_appointments_enabled := v_exception.appointment_enabled;
    v_opens := v_exception.opens_at; v_closes := v_exception.closes_at;
    v_break_start := null; v_break_end := null; v_24_hours := false;
    v_capacity := coalesce(v_exception.appointment_capacity,v_weekly.appointment_capacity,1);
  else
    v_capacity := coalesce(v_weekly.appointment_capacity,1);
  end if;
  if v_is_closed or not v_appointments_enabled then raise exception 'Clinic is not accepting appointments at this time'; end if;
  if not v_24_hours and (v_opens is null or v_closes is null or p_scheduled_time < v_opens
       or (p_scheduled_time + make_interval(mins=>v_duration))::time > v_closes) then
    raise exception 'Appointment falls outside published clinic hours';
  end if;
  if v_break_start is not null and p_scheduled_time < v_break_end
       and (p_scheduled_time + make_interval(mins=>v_duration))::time > v_break_start then
    raise exception 'Appointment overlaps the clinic break';
  end if;

  v_start := (p_scheduled_date + p_scheduled_time) at time zone 'Asia/Karachi';
  v_end := v_start + make_interval(mins=>v_duration);
  perform pg_advisory_xact_lock(hashtextextended(v_provider::text, 0));
  if exists (
    select 1 from public.vet_appointments a
     where a.veterinarian_user_id=v_provider and a.status='scheduled'
       and a.clinic_request_id is distinct from p_request_id and a.starts_at<v_end and a.ends_at>v_start
  ) then raise exception 'This veterinarian already has an appointment during that time'; end if;
  perform pg_advisory_xact_lock(hashtextextended('clinic:'||v_clinic.id::text,0));
  if (select count(*) from public.vet_appointments a where a.clinic_id=v_clinic.id
       and a.status='scheduled' and a.clinic_request_id is distinct from p_request_id
       and a.starts_at<v_end and a.ends_at>v_start) >= v_capacity then
    raise exception 'The clinic has reached its appointment capacity for this time';
  end if;

  update public.clinic_appointment_requests set
    status='scheduled', assigned_veterinarian_id=v_provider,
    scheduled_date=p_scheduled_date, scheduled_time=p_scheduled_time,
    owner_note=left(nullif(btrim(p_owner_note),''),2000)
   where id=p_request_id;

  insert into public.vet_appointments (
    clinic_request_id,clinic_id,requester_id,veterinarian_user_id,service_id,starts_at,ends_at,
    timezone,status,duration_minutes,fee_pkr
  ) values (
    v_request.id,v_clinic.id,v_request.requester_id,v_provider,v_request.service_id,v_start,v_end,
    'Asia/Karachi','scheduled',v_duration,v_fee
  ) on conflict (clinic_request_id) do update set
    veterinarian_user_id=excluded.veterinarian_user_id,service_id=excluded.service_id,
    starts_at=excluded.starts_at,ends_at=excluded.ends_at,status='scheduled',
    duration_minutes=excluded.duration_minutes,fee_pkr=excluded.fee_pkr;
  select id into v_result from public.vet_appointments where clinic_request_id=v_request.id;
  return v_result;
end;
$$;

revoke all on function public.confirm_clinic_appointment_request(uuid,uuid,date,time,numeric,text) from public,anon;
grant execute on function public.confirm_clinic_appointment_request(uuid,uuid,date,time,numeric,text) to authenticated;

create or replace function public.request_veterinarian_appointment(
  p_veterinarian_user_id uuid,
  p_idempotency_key uuid,
  p_starts_on date,
  p_starts_at time,
  p_booking_mode text,
  p_contact_name text,
  p_contact_email text,
  p_contact_phone text,
  p_animal_species text,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_requester uuid := auth.uid();
  v_availability public.veterinarian_appointment_availability%rowtype;
  v_exception record;
  v_duration integer;
  v_fee numeric(12,2);
  v_start timestamptz;
  v_end timestamptz;
  v_id uuid;
  v_is_closed boolean := false;
  v_enabled boolean := false;
  v_opens time;
  v_closes time;
  v_break_start time;
  v_break_end time;
begin
  if v_requester is null then raise exception 'Authentication required'; end if;
  if p_veterinarian_user_id is null or p_idempotency_key is null or p_starts_on is null or p_starts_at is null then
    raise exception 'Veterinarian, request key and requested time are required';
  end if;
  if p_veterinarian_user_id=v_requester then raise exception 'You cannot book an appointment with your own profile'; end if;
  select id into v_id from public.vet_appointments
   where requester_id=v_requester and idempotency_key=p_idempotency_key;
  if found then return v_id; end if;
  if p_booking_mode not in ('online','home_visit','farm_visit') then raise exception 'Invalid appointment mode'; end if;
  if nullif(btrim(p_contact_name),'') is null or char_length(btrim(p_contact_name))>160 then raise exception 'A valid contact name is required'; end if;
  if coalesce(nullif(btrim(p_contact_email),''),'')='' and coalesce(nullif(btrim(p_contact_phone),''),'')='' then
    raise exception 'Provide an email address or phone number';
  end if;
  if char_length(coalesce(p_contact_email,''))>254 or char_length(coalesce(p_contact_phone,''))>40 then
    raise exception 'Contact details are too long';
  end if;
  if nullif(btrim(p_reason),'') is null or char_length(btrim(p_reason))>2000 then raise exception 'Appointment reason is required'; end if;
  if p_starts_on < (now() at time zone 'Asia/Karachi')::date then raise exception 'Appointment date must be today or later'; end if;
  if p_starts_on = (now() at time zone 'Asia/Karachi')::date and p_starts_at <= (now() at time zone 'Asia/Karachi')::time then
    raise exception 'Appointment time must be in the future';
  end if;
  if not exists (
    select 1 from public.public_veterinarians v where v.user_id=p_veterinarian_user_id
  ) or not private.vet_appointment_opted_in(p_veterinarian_user_id) then
    raise exception 'Veterinarian is not accepting appointment requests';
  end if;

  select * into v_availability from public.veterinarian_appointment_availability a
    where a.veterinarian_user_id=p_veterinarian_user_id and a.day_of_week=extract(dow from p_starts_on)::smallint;
  v_duration:=coalesce(v_availability.slot_minutes,30); v_enabled:=coalesce(v_availability.is_open and v_availability.appointment_enabled,false);
  v_opens:=v_availability.opens_at; v_closes:=v_availability.closes_at;
  v_break_start:=v_availability.break_start; v_break_end:=v_availability.break_end;
  select e.is_closed,e.opens_at,e.closes_at,e.appointment_enabled into v_exception
    from public.veterinarian_appointment_exceptions e
   where e.veterinarian_user_id=p_veterinarian_user_id and e.exception_date=p_starts_on;
  if found then
    v_is_closed:=v_exception.is_closed; v_enabled:=not v_exception.is_closed and v_exception.appointment_enabled;
    v_opens:=v_exception.opens_at; v_closes:=v_exception.closes_at; v_break_start:=null; v_break_end:=null;
  end if;
  if v_is_closed or not v_enabled then raise exception 'Veterinarian is not accepting appointments on this date'; end if;
  if v_opens is null or v_closes is null or p_starts_at<v_opens
    or (p_starts_at+make_interval(mins=>v_duration))::time>v_closes then
    raise exception 'Requested time is outside the veterinarian appointment hours';
  end if;
  if mod((extract(epoch from (p_starts_at-v_opens))/60)::integer,v_duration)<>0 then
    raise exception 'Requested time must align with the published slot length';
  end if;
  if v_break_start is not null and p_starts_at<v_break_end
    and (p_starts_at+make_interval(mins=>v_duration))::time>v_break_start then
    raise exception 'Requested time overlaps the veterinarian break';
  end if;

  v_start:=(p_starts_on+p_starts_at) at time zone 'Asia/Karachi';
  v_end:=v_start+make_interval(mins=>v_duration);
  perform pg_advisory_xact_lock(hashtextextended(p_veterinarian_user_id::text,0));
  if exists(select 1 from public.vet_appointments a where a.veterinarian_user_id=p_veterinarian_user_id
    and a.status='scheduled' and a.starts_at<v_end and a.ends_at>v_start) then
    raise exception 'This time was just booked. Please choose another available slot';
  end if;
  select cp.fee_pkr into v_fee from public.consultation_preferences cp where cp.user_id=p_veterinarian_user_id;
  insert into public.vet_appointments(
    requester_id,veterinarian_user_id,starts_at,ends_at,timezone,status,duration_minutes,fee_pkr,
    booking_mode,contact_name,contact_email,contact_phone,animal_species,reason,idempotency_key
  ) values (
    v_requester,p_veterinarian_user_id,v_start,v_end,'Asia/Karachi','requested',v_duration,coalesce(v_fee,0),
    p_booking_mode,left(btrim(p_contact_name),160),nullif(btrim(p_contact_email),''),nullif(btrim(p_contact_phone),''),
    nullif(left(btrim(coalesce(p_animal_species,'')),80),''),btrim(p_reason),p_idempotency_key
  ) on conflict (requester_id,idempotency_key) where idempotency_key is not null do nothing;
  select id into v_id from public.vet_appointments where requester_id=v_requester and idempotency_key=p_idempotency_key;
  return v_id;
end;
$$;

create or replace function public.get_veterinarian_open_slots(p_veterinarian_user_id uuid,p_date date)
returns table(slot_time time,duration_minutes integer,fee_pkr numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_availability public.veterinarian_appointment_availability%rowtype;
  v_exception record;
  v_enabled boolean:=false;
  v_is_closed boolean:=false;
  v_open time;
  v_close time;
  v_break_start time;
  v_break_end time;
  v_duration integer:=30;
  v_fee numeric(12,2):=0;
begin
  if p_veterinarian_user_id is null or p_date is null then raise exception 'Veterinarian and date are required'; end if;
  if p_date<(now() at time zone 'Asia/Karachi')::date or p_date>(now() at time zone 'Asia/Karachi')::date+90 then
    raise exception 'Choose a date within the next 90 days';
  end if;
  if not exists(select 1 from public.public_veterinarians v where v.user_id=p_veterinarian_user_id)
     or not private.vet_appointment_opted_in(p_veterinarian_user_id) then
    raise exception 'Veterinarian is not accepting appointment requests';
  end if;
  select * into v_availability from public.veterinarian_appointment_availability a
   where a.veterinarian_user_id=p_veterinarian_user_id
     and a.day_of_week=extract(dow from p_date)::smallint;
  v_enabled:=coalesce(v_availability.is_open and v_availability.appointment_enabled,false);
  v_open:=v_availability.opens_at; v_close:=v_availability.closes_at;
  v_break_start:=v_availability.break_start; v_break_end:=v_availability.break_end;
  v_duration:=coalesce(v_availability.slot_minutes,30);
  select e.is_closed,e.opens_at,e.closes_at,e.appointment_enabled into v_exception
    from public.veterinarian_appointment_exceptions e
   where e.veterinarian_user_id=p_veterinarian_user_id and e.exception_date=p_date;
  if found then
    v_is_closed:=v_exception.is_closed; v_enabled:=not v_exception.is_closed and v_exception.appointment_enabled;
    v_open:=v_exception.opens_at; v_close:=v_exception.closes_at; v_break_start:=null; v_break_end:=null;
  end if;
  if v_is_closed or not v_enabled or v_open is null or v_close is null then return; end if;
  select cp.fee_pkr into v_fee from public.consultation_preferences cp where cp.user_id=p_veterinarian_user_id;
  return query
    select s.slot::time,v_duration,coalesce(v_fee,0)
      from generate_series(p_date+v_open,p_date+v_close-make_interval(mins=>v_duration),make_interval(mins=>v_duration)) s(slot)
     where (s.slot at time zone 'Asia/Karachi')>now()
       and (v_break_start is null or s.slot::time>=v_break_end
         or (s.slot+make_interval(mins=>v_duration))::time<=v_break_start)
       and not exists(select 1 from public.vet_appointments a
         where a.veterinarian_user_id=p_veterinarian_user_id and a.status='scheduled'
           and (s.slot at time zone 'Asia/Karachi')<a.ends_at
           and ((s.slot+make_interval(mins=>v_duration)) at time zone 'Asia/Karachi')>a.starts_at)
     order by s.slot;
end;
$$;

revoke all on function public.get_veterinarian_open_slots(uuid,date) from public;
grant execute on function public.get_veterinarian_open_slots(uuid,date) to anon,authenticated;

create or replace function public.confirm_veterinarian_appointment(p_appointment_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid();
  v_appointment public.vet_appointments%rowtype;
  v_availability public.veterinarian_appointment_availability%rowtype;
  v_exception record;
  v_enabled boolean:=false;
  v_is_closed boolean:=false;
  v_opens time;
  v_closes time;
  v_break_start time;
  v_break_end time;
  v_local_start timestamp;
  v_local_end timestamp;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  select * into v_appointment from public.vet_appointments where id=p_appointment_id for update;
  if not found or v_appointment.clinic_request_id is not null then raise exception 'Independent appointment request not found'; end if;
  if v_appointment.veterinarian_user_id<>v_actor then raise exception 'Not authorized to confirm this appointment'; end if;
  if v_appointment.status<>'requested' then raise exception 'Appointment request is no longer awaiting confirmation'; end if;
  if not exists (select 1 from public.public_veterinarians v where v.user_id=v_actor)
    or not private.vet_appointment_opted_in(v_actor)
    then raise exception 'Veterinarian is not currently eligible to accept appointments'; end if;
  v_local_start:=v_appointment.starts_at at time zone 'Asia/Karachi';
  v_local_end:=v_appointment.ends_at at time zone 'Asia/Karachi';
  select * into v_availability from public.veterinarian_appointment_availability a
   where a.veterinarian_user_id=v_actor and a.day_of_week=extract(dow from v_local_start)::smallint;
  v_enabled:=coalesce(v_availability.is_open and v_availability.appointment_enabled,false);
  v_opens:=v_availability.opens_at; v_closes:=v_availability.closes_at;
  v_break_start:=v_availability.break_start; v_break_end:=v_availability.break_end;
  select e.is_closed,e.opens_at,e.closes_at,e.appointment_enabled into v_exception
    from public.veterinarian_appointment_exceptions e
   where e.veterinarian_user_id=v_actor and e.exception_date=v_local_start::date;
  if found then
    v_is_closed:=v_exception.is_closed; v_enabled:=not v_exception.is_closed and v_exception.appointment_enabled;
    v_opens:=v_exception.opens_at; v_closes:=v_exception.closes_at; v_break_start:=null; v_break_end:=null;
  end if;
  if v_is_closed or not v_enabled or v_opens is null or v_closes is null
     or v_local_start::time<v_opens or v_local_end::time>v_closes then
    raise exception 'Appointment no longer fits the veterinarian schedule';
  end if;
  if v_break_start is not null and v_local_start::time<v_break_end and v_local_end::time>v_break_start then
    raise exception 'Appointment no longer fits the veterinarian break';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_actor::text,0));
  if exists(select 1 from public.vet_appointments a where a.veterinarian_user_id=v_actor and a.status='scheduled'
    and a.id<>v_appointment.id and a.starts_at<v_appointment.ends_at and a.ends_at>v_appointment.starts_at) then
    raise exception 'This veterinarian already has an appointment during that time';
  end if;
  update public.vet_appointments set status='scheduled' where id=v_appointment.id;
  return v_appointment.id;
end;
$$;

create or replace function public.decline_veterinarian_appointment(p_appointment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid();
  v_appointment public.vet_appointments%rowtype;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  select * into v_appointment from public.vet_appointments where id=p_appointment_id for update;
  if not found or v_appointment.clinic_request_id is not null then raise exception 'Independent appointment request not found'; end if;
  if v_appointment.veterinarian_user_id<>v_actor then raise exception 'Not authorized to decline this appointment'; end if;
  if v_appointment.status<>'requested' then raise exception 'Appointment request is no longer awaiting confirmation'; end if;
  update public.vet_appointments set status='declined' where id=v_appointment.id;
end;
$$;

create or replace function public.reschedule_veterinarian_appointment(p_appointment_id uuid,p_starts_on date,p_starts_at time)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid:=auth.uid();
  v_appointment public.vet_appointments%rowtype;
  v_availability public.veterinarian_appointment_availability%rowtype;
  v_exception record;
  v_enabled boolean:=false;
  v_is_closed boolean:=false;
  v_open time;
  v_close time;
  v_break_start time;
  v_break_end time;
  v_slot integer:=30;
  v_start timestamptz;
  v_end timestamptz;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  select * into v_appointment from public.vet_appointments where id=p_appointment_id for update;
  if not found or v_appointment.clinic_request_id is not null then raise exception 'Independent appointment not found'; end if;
  if v_appointment.veterinarian_user_id<>v_actor then raise exception 'Not authorized to reschedule this appointment'; end if;
  if v_appointment.status<>'scheduled' then raise exception 'Only a confirmed appointment can be rescheduled'; end if;
  if not exists(select 1 from public.public_veterinarians v where v.user_id=v_actor)
     or not private.vet_appointment_opted_in(v_actor) then raise exception 'Veterinarian is no longer eligible for appointment bookings'; end if;
  if p_starts_on is null or p_starts_at is null or p_starts_on<(now() at time zone 'Asia/Karachi')::date
     or p_starts_on>(now() at time zone 'Asia/Karachi')::date+90 then raise exception 'Choose a future date within 90 days'; end if;
  if p_starts_on=(now() at time zone 'Asia/Karachi')::date and p_starts_at<=(now() at time zone 'Asia/Karachi')::time then
    raise exception 'Choose a future time';
  end if;
  select * into v_availability from public.veterinarian_appointment_availability a
   where a.veterinarian_user_id=v_actor and a.day_of_week=extract(dow from p_starts_on)::smallint;
  v_enabled:=coalesce(v_availability.is_open and v_availability.appointment_enabled,false);
  v_open:=v_availability.opens_at;v_close:=v_availability.closes_at;
  v_break_start:=v_availability.break_start;v_break_end:=v_availability.break_end;
  v_slot:=coalesce(v_availability.slot_minutes,30);
  select e.is_closed,e.opens_at,e.closes_at,e.appointment_enabled into v_exception
   from public.veterinarian_appointment_exceptions e
   where e.veterinarian_user_id=v_actor and e.exception_date=p_starts_on;
  if found then
    v_is_closed:=v_exception.is_closed;v_enabled:=not v_exception.is_closed and v_exception.appointment_enabled;
    v_open:=v_exception.opens_at;v_close:=v_exception.closes_at;v_break_start:=null;v_break_end:=null;
  end if;
  if v_is_closed or not v_enabled or v_open is null or v_close is null
     or p_starts_at<v_open or (p_starts_at+make_interval(mins=>v_appointment.duration_minutes))::time>v_close then
    raise exception 'The new time is outside your appointment hours';
  end if;
  if mod((extract(epoch from (p_starts_at-v_open))/60)::integer,v_slot)<>0 then
    raise exception 'The new time must align with your appointment slots';
  end if;
  if v_break_start is not null and p_starts_at<v_break_end
     and (p_starts_at+make_interval(mins=>v_appointment.duration_minutes))::time>v_break_start then
    raise exception 'The new time overlaps your break';
  end if;
  v_start:=(p_starts_on+p_starts_at) at time zone 'Asia/Karachi';
  v_end:=v_start+make_interval(mins=>v_appointment.duration_minutes);
  perform pg_advisory_xact_lock(hashtextextended(v_actor::text,0));
  if exists(select 1 from public.vet_appointments a where a.veterinarian_user_id=v_actor and a.status='scheduled'
    and a.id<>v_appointment.id and a.starts_at<v_end and a.ends_at>v_start) then
    raise exception 'This veterinarian already has an appointment during that time';
  end if;
  update public.vet_appointments set starts_at=v_start,ends_at=v_end where id=v_appointment.id;
  return v_appointment.id;
end;
$$;

create or replace function public.complete_veterinarian_appointment(p_appointment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid();
  v_appointment public.vet_appointments%rowtype;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  select * into v_appointment from public.vet_appointments where id=p_appointment_id for update;
  if not found or v_appointment.clinic_request_id is not null then raise exception 'Independent appointment not found'; end if;
  if v_appointment.veterinarian_user_id<>v_actor then raise exception 'Not authorized to complete this appointment'; end if;
  if v_appointment.status<>'scheduled' then raise exception 'Only a scheduled appointment can be completed'; end if;
  update public.vet_appointments set status='completed' where id=v_appointment.id;
end;
$$;

create or replace function public.cancel_veterinarian_appointment(p_appointment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid();
  v_appointment public.vet_appointments%rowtype;
begin
  if v_actor is null then raise exception 'Authentication required'; end if;
  select * into v_appointment from public.vet_appointments where id=p_appointment_id for update;
  if not found then raise exception 'Appointment not found'; end if;
  if v_actor is distinct from v_appointment.requester_id
     and v_actor is distinct from v_appointment.veterinarian_user_id
     and (v_appointment.clinic_id is null or not public.can_manage_clinic(v_appointment.clinic_id)) then
    raise exception 'Not authorized to cancel this appointment';
  end if;
  if v_appointment.status not in ('requested','scheduled') then raise exception 'Appointment cannot be cancelled in its current state'; end if;
  if v_appointment.clinic_request_id is not null then
    update public.clinic_appointment_requests set status='closed' where id=v_appointment.clinic_request_id;
  else
    update public.vet_appointments set status='cancelled' where id=v_appointment.id;
  end if;
end;
$$;

revoke all on function public.request_veterinarian_appointment(uuid,uuid,date,time,text,text,text,text,text,text) from public,anon;
revoke all on function public.confirm_veterinarian_appointment(uuid) from public,anon;
revoke all on function public.decline_veterinarian_appointment(uuid) from public,anon;
revoke all on function public.reschedule_veterinarian_appointment(uuid,date,time) from public,anon;
revoke all on function public.complete_veterinarian_appointment(uuid) from public,anon;
revoke all on function public.cancel_veterinarian_appointment(uuid) from public,anon;
grant execute on function public.request_veterinarian_appointment(uuid,uuid,date,time,text,text,text,text,text,text) to authenticated;
grant execute on function public.confirm_veterinarian_appointment(uuid) to authenticated;
grant execute on function public.decline_veterinarian_appointment(uuid) to authenticated;
grant execute on function public.reschedule_veterinarian_appointment(uuid,date,time) to authenticated;
grant execute on function public.complete_veterinarian_appointment(uuid) to authenticated;
grant execute on function public.cancel_veterinarian_appointment(uuid) to authenticated;

commit;
