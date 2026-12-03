begin;

-- Depends on the reconciled registration details, consultation foundation +
-- operations, and appointment engine migrations. Deploy as one staged upgrade
-- with the application: old app versions used the directory as an owner gate.
do $$
begin
  if to_regclass('public.registration_profile_details') is null
     or to_regclass('public.veterinarian_appointment_availability') is null
     or to_regclass('public.veterinarian_appointment_exceptions') is null
     or to_regclass('public.public_veterinarian_appointment_offers') is null
     or to_regclass('public.public_consultation_availability') is null
     or to_regprocedure('public.consultation_joinable(uuid)') is null then
    raise exception 'Reconcile registration, consultation, and appointment engine schema before practice opt-in';
  end if;
end $$;

create table public.vet_practice_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  offers_services boolean not null
);
alter table public.vet_practice_preferences enable row level security;
revoke all on public.vet_practice_preferences from public, anon, authenticated;
grant select(user_id,offers_services), insert(user_id,offers_services), update(offers_services)
  on public.vet_practice_preferences to authenticated;

-- An unverified veterinarian can choose an intent, but cannot self-approve.
-- Owners cannot create or update another identity's row, nor transfer their key.
create policy vet_practice_preferences_owner_select on public.vet_practice_preferences
  for select to authenticated using (user_id=(select auth.uid()));
create policy vet_practice_preferences_owner_insert on public.vet_practice_preferences
  for insert to authenticated with check (
    user_id=(select auth.uid())
    and exists(select 1 from public.veterinarian_profiles v where v.user_id=(select auth.uid()))
  );
create policy vet_practice_preferences_owner_update on public.vet_practice_preferences
  for update to authenticated using (user_id=(select auth.uid()))
  with check (
    user_id=(select auth.uid())
    and exists(select 1 from public.veterinarian_profiles v where v.user_id=(select auth.uid()))
  );

-- Read only an actual JSON boolean. Legacy records lacking a preference keep
-- their prior directory eligibility; malformed input grants no new authority.
create function private.vet_practice_intent(p_user_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(
    (select choice.offers_services from public.vet_practice_preferences choice where choice.user_id=p_user_id),
    (select case when jsonb_typeof(details.category_details->'offer_veterinary_services')='boolean'
                 then (details.category_details->>'offer_veterinary_services')::boolean
                 when details.category_details ? 'offer_veterinary_services' then false end
       from public.registration_profile_details details where details.user_id=p_user_id),
    true
  )
$$;
revoke all on function private.vet_practice_intent(uuid) from public, anon, authenticated;

-- This is the pre-existing active/profile/PVMC approval rule, deliberately
-- independent from public discovery. No private credential data is returned.
create function private.veterinarian_has_active_credential(p_user_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.veterinarian_profiles v join public.profiles p on p.id=v.user_id
    where v.user_id=p_user_id and p.account_status='active'
      and v.verification_status='approved' and v.pvmc_verification_status='approved'
  )
$$;
revoke all on function private.veterinarian_has_active_credential(uuid) from public, anon, authenticated;
-- RLS requires a callable predicate, but callers may only query their own eligibility.
create function private.current_veterinarian_has_active_credential()
returns boolean language sql stable security definer set search_path='' as $$
  select private.veterinarian_has_active_credential(auth.uid())
$$;
revoke all on function private.current_veterinarian_has_active_credential() from public, anon, authenticated;
grant execute on function private.current_veterinarian_has_active_credential() to authenticated;

create function public.get_my_vet_practice_intent()
returns boolean language sql stable security definer set search_path='' as $$
  select case when auth.uid() is not null
              and exists(select 1 from public.veterinarian_profiles v where v.user_id=auth.uid())
         then private.vet_practice_intent(auth.uid()) else null end
$$;
revoke all on function public.get_my_vet_practice_intent() from public, anon, authenticated;
grant execute on function public.get_my_vet_practice_intent() to authenticated;

create function public.set_my_vet_practice_intent(p_offers_services boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare current_user_id uuid := auth.uid();
begin
  if current_user_id is null or p_offers_services is null then
    raise exception 'A signed-in veterinarian and an explicit choice are required';
  end if;
  insert into public.vet_practice_preferences(user_id,offers_services)
  values(current_user_id,p_offers_services)
  on conflict(user_id) do update set offers_services=excluded.offers_services;
  return p_offers_services;
end $$;
revoke all on function public.set_my_vet_practice_intent(boolean) from public, anon, authenticated;
grant execute on function public.set_my_vet_practice_intent(boolean) to authenticated;

-- Public surfaces (directory, detail, homepage and sitemap) share these views.
-- Preserve the existing columns and redaction of account email and phone.


create or replace view public.public_veterinarians with (security_barrier=true) as
select v.user_id,p.full_name,v.qualifications,v.specialization,v.years_experience,coalesce(v.city,p.city) as city,v.services,true as profile_verified,true as pvmc_verified,v.image_url,
       v.veterinary_sector,coalesce(v.province,p.province) as province,coalesce(v.district,p.district) as district,coalesce(v.tehsil,p.tehsil) as tehsil,
       null::text as public_phone,null::text as contact_email,null::text as address,null::text as google_maps_url
from public.veterinarian_profiles v join public.profiles p on p.id=v.user_id
left join public.vet_practice_preferences vet_choice on vet_choice.user_id=v.user_id
left join public.registration_profile_details vet_registration on vet_registration.user_id=v.user_id
where p.account_status='active' and v.verification_status='approved' and v.pvmc_verification_status='approved'
  and v.pvmc_number ~ '[^[:space:]]'
  and coalesce(vet_choice.offers_services,
    case when jsonb_typeof(vet_registration.category_details->'offer_veterinary_services')='boolean'
      then (vet_registration.category_details->>'offer_veterinary_services')::boolean
      when vet_registration.category_details ? 'offer_veterinary_services' then false end,
    true);

create or replace view public.public_managed_veterinarians with (security_barrier=true) as
select id::text as user_id, full_name, qualifications, specialization, years_experience, city,
       services, true as profile_verified, true as pvmc_verified, image_url,
       veterinary_sector, province, district, tehsil, public_phone, contact_email, address, google_maps_url
from public.managed_people m
left join public.vet_practice_preferences managed_choice on managed_choice.user_id=m.claimed_by
left join public.registration_profile_details managed_registration on managed_registration.user_id=m.claimed_by
where profile_kind='veterinarian' and is_published and verification_status='approved' and pvmc_verification_status='approved'
  and m.pvmc_number ~ '[^[:space:]]'
  and coalesce(managed_choice.offers_services,
    case when jsonb_typeof(managed_registration.category_details->'offer_veterinary_services')='boolean'
      then (managed_registration.category_details->>'offer_veterinary_services')::boolean
      when managed_registration.category_details ? 'offer_veterinary_services' then false end,
    true);

-- For raw table RLS, expose only the ordinary public visibility of an existing
-- managed veterinarian record, not a preference or eligibility check by account ID.
create function private.managed_veterinarian_publicly_visible(p_managed_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.managed_people m where m.id=p_managed_id
      and m.profile_kind='veterinarian' and m.is_published
      and m.verification_status='approved' and m.pvmc_verification_status='approved'
      and m.pvmc_number ~ '[^[:space:]]'
      and (m.claimed_by is null or private.vet_practice_intent(m.claimed_by))
  )
$$;
revoke all on function private.managed_veterinarian_publicly_visible(uuid) from public, anon, authenticated;
grant execute on function private.managed_veterinarian_publicly_visible(uuid) to anon, authenticated;

-- A staff record must not bypass a missing PVMC number or a linked vet's
-- opt-out via the anonymous API. Existing staff review access stays available.
create policy managed_veterinarian_practice_intent_anon on public.managed_people
  as restrictive for select to anon
  using (profile_kind<>'veterinarian' or private.managed_veterinarian_publicly_visible(id));
create policy managed_veterinarian_practice_intent_auth on public.managed_people
  as restrictive for select to authenticated
  using (profile_kind<>'veterinarian' or private.managed_veterinarian_publicly_visible(id)
    or public.has_admin_permission('directories.manage') or public.has_admin_permission('profiles.review'));

-- Owner settings are credential-gated, not directory-gated. This permits a
-- verified hidden owner to edit hours or opt back in without weakening RLS.
alter policy consultation_preferences_insert on public.consultation_preferences
  with check (user_id=(select auth.uid()) and private.current_veterinarian_has_active_credential());
alter policy consultation_preferences_update on public.consultation_preferences
  using (user_id=(select auth.uid()) and private.current_veterinarian_has_active_credential())
  with check (user_id=(select auth.uid()) and private.current_veterinarian_has_active_credential());
alter policy veterinarian_appointment_availability_owner_insert on public.veterinarian_appointment_availability
  with check (veterinarian_user_id=(select auth.uid()) and private.current_veterinarian_has_active_credential());
alter policy veterinarian_appointment_availability_owner_update on public.veterinarian_appointment_availability
  with check (veterinarian_user_id=(select auth.uid()) and private.current_veterinarian_has_active_credential());
alter policy veterinarian_appointment_exceptions_owner_manage on public.veterinarian_appointment_exceptions
  with check (veterinarian_user_id=(select auth.uid()) and private.current_veterinarian_has_active_credential());

-- Public listing, booking and presence require a recorded PVMC number plus
-- approval. Incomplete legacy records are hidden, not rewritten or deleted.
-- Allied professional profiles and existing authorized visit history are unchanged.


create or replace view public.public_veterinarian_appointment_offers with (security_barrier=true) as
  select cp.user_id,cp.fee_pkr
    from public.consultation_preferences cp
    join public.public_veterinarians v on v.user_id=cp.user_id
   join public.veterinarian_profiles profile on profile.user_id=cp.user_id
   where cp.enabled and cp.appointment and nullif(btrim(profile.pvmc_number),'') is not null;

create or replace view public.public_consultation_availability with (security_barrier=true) as
select p.user_id,p.audio,p.video,p.appointment,
 case when p.availability='appointment' then 'appointment'
 when p.availability in ('available','busy') and p.heartbeat_at > statement_timestamp()-interval '90 seconds' then p.availability
 else 'offline' end as status,p.fee_pkr
from public.consultation_preferences p join public.public_veterinarians v using(user_id)
join public.profiles profile on profile.id=p.user_id and profile.account_status='active'
cross join public.consultation_settings s where s.id and s.enabled and p.enabled
 and exists (select 1 from public.veterinarian_profiles vp where vp.user_id=p.user_id and nullif(btrim(vp.pvmc_number),'') is not null);

-- Keep the authorization for existing consultation participants and previously
-- scheduled appointments distinct from public discovery. This private view is
-- accessed by existing security-definer functions / the participant-filtered view.


create or replace view private.verified_consultation_availability with (security_barrier=true) as
select p.user_id,p.audio,p.video,p.appointment,
 case when p.availability='appointment' then 'appointment'
 when p.availability in ('available','busy') and p.heartbeat_at > statement_timestamp()-interval '90 seconds' then p.availability
 else 'offline' end as status,p.fee_pkr
from public.consultation_preferences p
join public.profiles profile on profile.id=p.user_id and profile.account_status='active'
join public.veterinarian_profiles vp on vp.user_id=p.user_id
 and vp.verification_status='approved' and vp.pvmc_verification_status='approved'
cross join public.consultation_settings s where s.id and s.enabled and p.enabled;

revoke all on private.verified_consultation_availability from public, anon, authenticated;

create or replace view public.consultation_appointments with(security_barrier=true) as
select a.id,a.requester_id,c.owner_id as veterinarian,
 (a.scheduled_date+a.scheduled_time) at time zone 'Asia/Karachi' as starts_at,
 ((a.scheduled_date+a.scheduled_time) at time zone 'Asia/Karachi') + make_interval(mins=>cs.duration_minutes) as ends_at
from public.clinic_appointment_requests a
join public.clinics c on c.id=a.clinic_id
join public.service_catalog sc on sc.id=a.service_id and sc.is_active and sc.slug='tele-veterinary-consultation'
join public.clinic_services cs on cs.clinic_id=c.id and cs.service_id=sc.id and cs.is_active and cs.is_public and cs.booking_enabled
join private.verified_consultation_availability v on v.user_id=c.owner_id and v.appointment
where auth.uid() in (a.requester_id,c.owner_id) and a.status='scheduled' and cs.duration_minutes>0;

-- Preserve full original function bodies except the eligibility changes;
-- CREATE OR REPLACE retains the pre-existing EXECUTE grants.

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
  if not private.veterinarian_has_active_credential(v_provider) then
    raise exception 'Assigned veterinarian is not credential-verified';
  end if;

  -- New confirmations/reassignments require a recorded number. Let an
  -- already-scheduled, same-provider visit keep its existing lifecycle.
  if not exists (
    select 1 from public.veterinarian_profiles vp
    where vp.user_id=v_provider and vp.pvmc_number ~ '[^[:space:]]'
  ) and not (
    v_request.status='scheduled' and exists (
      select 1 from public.vet_appointments prior
      where prior.clinic_request_id=v_request.id
        and prior.veterinarian_user_id=v_provider and prior.status='scheduled'
    )
  ) then
    raise exception 'A recorded PVMC registration number is required for new clinic assignments';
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
    select 1 from public.public_veterinarian_appointment_offers v where v.user_id=p_veterinarian_user_id
  ) then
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
  if not exists(select 1 from public.public_veterinarian_appointment_offers v where v.user_id=p_veterinarian_user_id) then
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
  if not private.veterinarian_has_active_credential(v_actor)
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
  if not private.veterinarian_has_active_credential(v_actor)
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

create or replace function public.consultation_request(vet uuid, requested_mode text, booking uuid default null) returns uuid language plpgsql security definer set search_path='' as $$
declare caller uuid:=auth.uid(); session_id uuid;
begin
 if caller=vet or requested_mode is null or requested_mode not in ('audio','video') or not public.consultation_test_allowed(caller) or not public.consultation_test_allowed(vet) then raise exception 'Unavailable'; end if;
 -- Consistent lock order across both roles prevents overlapping incoming and outgoing sessions.
 perform id from public.profiles where id in (caller,vet) order by id for update;
 if booking is not null and not exists(select 1 from public.consultation_appointments where id=booking and requester_id=caller and veterinarian=vet and now() between starts_at and ends_at-interval '10 minutes') then raise exception 'Appointment unavailable'; end if;
 if (booking is null and not exists(select 1 from public.public_consultation_availability where user_id=vet))
 or not exists(select 1 from private.verified_consultation_availability where user_id=vet and (status='available' or booking is not null and status='appointment') and case requested_mode when 'audio' then audio else video end)
 or not exists(select 1 from public.consultation_settings where enabled and provider='daily') then raise exception 'Unavailable'; end if;
 if exists(select 1 from public.consultation_sessions where state in ('requested','provisioning','ready') and expires_at>clock_timestamp() and (requester in (caller,vet) or veterinarian in (caller,vet))) then raise exception 'Participant busy'; end if;
 insert into public.consultation_sessions(requester,veterinarian,mode,appointment_id) values(caller,vet,requested_mode,booking) returning id into session_id;
 return session_id;
end $$;

create or replace function public.consultation_respond(session_id uuid, decision text) returns void language plpgsql security definer set search_path='' as $$
declare s public.consultation_sessions; period date; deadline timestamptz:=clock_timestamp()+interval '10 minutes';
begin
 select * into s from public.consultation_sessions where id=session_id for update;
 if not found or s.state<>'requested' or s.expires_at<=clock_timestamp() or not public.consultation_test_allowed(auth.uid()) then raise exception 'Unavailable'; end if;
 if decision='cancel' and auth.uid()=s.requester or decision='decline' and auth.uid()=s.veterinarian then
 update public.consultation_sessions set state=case decision when 'cancel' then 'cancelled' else 'declined' end,ended_at=now() where id=s.id; return;
 end if;
 if decision is distinct from 'accept' or auth.uid()<>s.veterinarian or not public.consultation_test_allowed(s.requester)
 or not exists(select 1 from private.verified_consultation_availability where user_id=s.veterinarian and (status='available' or s.appointment_id is not null and status='appointment') and case s.mode when 'audio' then audio else video end)
 or not exists(select 1 from public.consultation_settings where enabled and provider='daily') then raise exception 'Unavailable'; end if;
 if s.appointment_id is not null and not exists(select 1 from public.consultation_appointments where id=s.appointment_id and veterinarian=s.veterinarian and requester_id=s.requester and now()>=starts_at and deadline<=ends_at) then raise exception 'Appointment unavailable'; end if;
 period:=date_trunc('month',now() at time zone 'UTC')::date;
 if date_trunc('month',deadline at time zone 'UTC')::date<>period then raise exception 'Budget period closing'; end if;
 update public.consultation_months set reserved_minutes=reserved_minutes+20 where month_start=period and limit_minutes-used_minutes-reserved_minutes>=20;
 if not found then raise exception 'Budget unavailable'; end if;
 update public.consultation_sessions set state='provisioning',accepted_at=now(),expires_at=deadline,reservation_month=period,reserved_minutes=20 where id=s.id;
end $$;

create or replace function public.consultation_joinable(session_id uuid) returns table (id uuid,mode text,expires_at timestamptz) language sql stable security definer set search_path='' as $$
 select s.id,s.mode,s.expires_at from public.consultation_sessions s
 join public.consultation_settings config on config.id and config.enabled and config.provider='daily'
 join private.verified_consultation_availability p on p.user_id=s.veterinarian
 where s.id=session_id and auth.uid() in (s.requester,s.veterinarian)
 and public.consultation_test_allowed(s.requester) and public.consultation_test_allowed(s.veterinarian)
 and (s.appointment_id is null or exists(select 1 from public.consultation_appointments a where a.id=s.appointment_id and a.requester_id=s.requester and a.veterinarian=s.veterinarian and now() between a.starts_at and a.ends_at))
 and s.state='ready' and s.expires_at>now() and case s.mode when 'audio' then p.audio else p.video end
$$;

commit;

