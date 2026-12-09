begin;

-- Synthetic staging only. Empty allowlist by default; do not add production customers.
create table private.vc_checkout_test_accounts (
  account_id uuid primary key references public.profiles(id) on delete cascade
);
create table private.vc_checkout_test_animals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  name text not null check (char_length(name) between 1 and 80),
  sector text not null check (sector ~ '^[a-z_]{1,40}$'),
  species text not null check (species ~ '^[a-z_]{1,80}$'),
  created_at timestamptz not null default now()
);
create table private.vc_checkout_tests (
  appointment_id uuid primary key references public.vet_appointments(id) on delete restrict,
  animal_id uuid not null references private.vc_checkout_test_animals(id) on delete restrict,
  animal_snapshot jsonb not null,
  fee_paisa bigint not null check (fee_paisa > 0),
  hold_until timestamptz not null,
  receipt_event text unique,
  reconciled_at timestamptz,
  confirmed_at timestamptz,
  check ((receipt_event is null)=(reconciled_at is null)),
  check (confirmed_at is null or reconciled_at is not null)
);
create table private.vc_checkout_test_events (
  appointment_id uuid not null references private.vc_checkout_tests(appointment_id) on delete restrict,
  event text not null check (event in ('held','test_payment_reconciled','confirmed')),
  occurred_at timestamptz not null default now(),
  primary key (appointment_id,event)
);
alter table private.vc_checkout_test_accounts enable row level security;
alter table private.vc_checkout_test_animals enable row level security;
alter table private.vc_checkout_tests enable row level security;
alter table private.vc_checkout_test_events enable row level security;
revoke all on private.vc_checkout_test_accounts, private.vc_checkout_test_animals,
  private.vc_checkout_tests, private.vc_checkout_test_events from public, anon, authenticated, service_role;

create function private.vc_checkout_test_customer(p_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from private.vc_checkout_test_accounts t join public.profiles p on p.id=t.account_id
    join auth.users u on u.id=p.id
    where t.account_id=p_id and p.account_status='active'
      and (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
  );
$$;
revoke all on function private.vc_checkout_test_customer(uuid) from public, anon, authenticated, service_role;

create function public.create_synthetic_checkout_animal(p_name text,p_sector text,p_species text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if not private.vc_checkout_test_customer(auth.uid()) then raise exception 'Synthetic checkout unavailable'; end if;
  if not exists(select 1 from public.public_reviewed_vet_service_offers o where o.sector=p_sector and o.species=p_species) then
    raise exception 'Select a reviewed animal sector and species';
  end if;
  insert into private.vc_checkout_test_animals(owner_id,name,sector,species)
  values(auth.uid(),btrim(p_name),p_sector,p_species) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.create_synthetic_checkout_animal(text,text,text) from public, anon, authenticated;
grant execute on function public.create_synthetic_checkout_animal(text,text,text) to authenticated;

create function public.start_synthetic_reviewed_checkout(
  p_animal_id uuid,p_veterinarian uuid,p_key uuid,p_day date,p_time time,p_offer uuid,p_revision text,
  p_name text,p_email text,p_phone text,p_reason text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_pet private.vc_checkout_test_animals%rowtype;
  v_checkout private.vc_checkout_tests%rowtype;
  v_appointment public.vet_appointments%rowtype;
  v_id uuid;
  v_until timestamptz;
begin
  if not private.vc_checkout_test_customer(auth.uid()) or not private.vc_checkout_test_customer(p_veterinarian)
    then raise exception 'Synthetic checkout unavailable'; end if;
  select * into v_pet from private.vc_checkout_test_animals where id=p_animal_id and owner_id=auth.uid();
  if not found then raise exception 'Animal profile not available'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_veterinarian::text,0));
  v_id:=public.request_reviewed_vet_service_appointment(p_veterinarian,p_key,p_day,p_time,p_offer,p_revision,
    p_name,p_email,p_phone,v_pet.species,p_reason);
  select * into v_appointment from public.vet_appointments where id=v_id;
  if v_appointment.service_offer_snapshot->>'sector' is distinct from v_pet.sector
    or v_appointment.service_offer_snapshot->>'revision' is distinct from p_revision then
    raise exception 'Animal sector or offer revision does not match';
  end if;
  select * into v_checkout from private.vc_checkout_tests where appointment_id=v_id;
  if found then
    if v_checkout.animal_id<>v_pet.id then raise exception 'Booking already belongs to a different animal'; end if;
    return v_id;
  end if;
  if v_appointment.status<>'requested' or v_appointment.fee_pkr<=0 then raise exception 'Paid request required'; end if;
  v_until:=least(v_appointment.starts_at,clock_timestamp()+interval '15 minutes');
  if v_until<=clock_timestamp() then raise exception 'Time slot is no longer available'; end if;
  if exists(select 1 from private.vc_checkout_tests c join public.vet_appointments a on a.id=c.appointment_id
     where a.veterinarian_user_id=p_veterinarian and a.id<>v_id and a.status='requested'
       and c.hold_until>clock_timestamp() and a.starts_at<v_appointment.ends_at and a.ends_at>v_appointment.starts_at)
    then raise exception 'A checkout already holds this time'; end if;
  insert into private.vc_checkout_tests(appointment_id,animal_id,animal_snapshot,fee_paisa,hold_until)
  values(v_id,v_pet.id,jsonb_build_object('name',v_pet.name,'sector',v_pet.sector,'species',v_pet.species),
    (v_appointment.fee_pkr*100)::bigint,v_until);
  insert into private.vc_checkout_test_events(appointment_id,event) values(v_id,'held');
  return v_id;
end;
$$;
revoke all on function public.start_synthetic_reviewed_checkout(uuid,uuid,uuid,date,time,uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.start_synthetic_reviewed_checkout(uuid,uuid,uuid,date,time,uuid,text,text,text,text,text) to authenticated;

-- Preview form adapter. Animal and booking are saved in the same transaction.
create function public.start_synthetic_reviewed_checkout_form(
  p_animal_name text,p_animal_species text,p_veterinarian uuid,p_key uuid,p_day date,p_time time,
  p_offer uuid,p_revision text,p_name text,p_email text,p_phone text,p_reason text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_sector text;
  v_animal uuid;
  v_existing_name text;
begin
  if not private.vc_checkout_test_customer(auth.uid()) or not private.vc_checkout_test_customer(p_veterinarian)
    then raise exception 'Synthetic checkout unavailable'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_veterinarian::text,0));
  select c.animal_id,c.animal_snapshot->>'name' into v_animal,v_existing_name
    from public.vet_appointments a join private.vc_checkout_tests c on c.appointment_id=a.id
    where a.idempotency_key=p_key and a.requester_id=auth.uid();
  if found then
    if v_existing_name is distinct from btrim(p_animal_name) then raise exception 'Booking already belongs to a different animal'; end if;
    if not exists(
      select 1 from private.vc_checkout_test_animals pet where pet.id=v_animal and pet.species=p_animal_species
    ) then raise exception 'Booking already belongs to a different species'; end if;
  else
    select o.sector into v_sector from public.public_reviewed_vet_service_offers o
      where o.id=p_offer and o.veterinarian_user_id=p_veterinarian and o.species=p_animal_species and o.revision=p_revision;
    if not found then raise exception 'Select the current reviewed species and offer'; end if;
    v_animal:=public.create_synthetic_checkout_animal(p_animal_name,v_sector,p_animal_species);
  end if;
  return public.start_synthetic_reviewed_checkout(v_animal,p_veterinarian,p_key,p_day,p_time,p_offer,p_revision,
    p_name,p_email,p_phone,p_reason);
end;
$$;
revoke all on function public.start_synthetic_reviewed_checkout_form(text,text,uuid,uuid,date,time,uuid,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.start_synthetic_reviewed_checkout_form(text,text,uuid,uuid,date,time,uuid,text,text,text,text,text) to authenticated;

-- No route or public token can assert payment. This accepts ONLY a staged synthetic event.
create function public.reconcile_synthetic_checkout(p_id uuid,p_event text,p_paisa bigint,p_currency text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_test private.vc_checkout_tests%rowtype;
  v_appointment public.vet_appointments%rowtype;
begin
  if p_event is null or p_event !~ '^fixture_[a-zA-Z0-9_-]{6,110}$' or p_currency is distinct from 'PKR' then
    raise exception 'Invalid synthetic payment event';
  end if;
  select * into v_appointment from public.vet_appointments where id=p_id for update;
  if not found or not private.vc_checkout_test_customer(v_appointment.requester_id)
     or not private.vc_checkout_test_customer(v_appointment.veterinarian_user_id) then
    raise exception 'Synthetic checkout unavailable';
  end if;
  select * into v_test from private.vc_checkout_tests where appointment_id=p_id for update;
  if not found or v_test.fee_paisa is distinct from p_paisa then raise exception 'Payment amount or booking does not match'; end if;
  if v_test.receipt_event=p_event then return p_id; end if;
  if v_appointment.status<>'requested' or v_test.receipt_event is not null or v_test.hold_until<=clock_timestamp()
    then raise exception 'Payment requires reconciliation review, not automatic confirmation'; end if;
  update private.vc_checkout_tests set receipt_event=p_event,reconciled_at=clock_timestamp() where appointment_id=p_id;
  insert into private.vc_checkout_test_events(appointment_id,event) values(p_id,'test_payment_reconciled');
  return p_id;
end;
$$;
revoke all on function public.reconcile_synthetic_checkout(uuid,text,bigint,text) from public, anon, authenticated, service_role;
grant execute on function public.reconcile_synthetic_checkout(uuid,text,bigint,text) to service_role;

create function private.vc_require_checkout_before_schedule()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_test private.vc_checkout_tests%rowtype;
begin
  if new.status<>'scheduled' then return new; end if;
  if tg_op='UPDATE' and old.status='scheduled' and new.starts_at=old.starts_at
     and new.ends_at=old.ends_at and new.veterinarian_user_id=old.veterinarian_user_id then return new; end if;
  if not exists (select 1 from private.vc_checkout_test_accounts) then return new; end if;
  -- Share the engine lock; existing scheduled records are not migrated or rewritten.
  perform pg_advisory_xact_lock(hashtextextended(new.veterinarian_user_id::text,0));
  if exists(select 1 from private.vc_checkout_tests c join public.vet_appointments a on a.id=c.appointment_id
      where a.veterinarian_user_id=new.veterinarian_user_id and a.id<>new.id and a.status='requested'
        and c.hold_until>clock_timestamp() and a.starts_at<new.ends_at and a.ends_at>new.starts_at)
    then raise exception 'A checkout already holds this time'; end if;
  select * into v_test from private.vc_checkout_tests where appointment_id=new.id for update;
  if not found then
    if new.service_offer_id is not null and private.vc_checkout_test_customer(new.requester_id)
      and private.vc_checkout_test_customer(new.veterinarian_user_id) then
      raise exception 'Start the synthetic checkout for this appointment first';
    end if;
    return new;
  end if;
  if v_test.confirmed_at is not null or v_test.reconciled_at is null or v_test.hold_until<=clock_timestamp()
       or auth.uid() is distinct from new.veterinarian_user_id
       or not private.vc_checkout_test_customer(new.requester_id)
       or not private.vc_checkout_test_customer(new.veterinarian_user_id) then
    raise exception 'The chosen doctor can confirm only after verified payment within the hold';
  end if;
  update private.vc_checkout_tests set confirmed_at=clock_timestamp() where appointment_id=new.id;
  insert into private.vc_checkout_test_events(appointment_id,event) values(new.id,'confirmed');
  return new;
end;
$$;
revoke all on function private.vc_require_checkout_before_schedule() from public, anon, authenticated, service_role;
create trigger vc_checkout_test_schedule_guard before insert or update of status,starts_at,ends_at,veterinarian_user_id
  on public.vet_appointments for each row execute function private.vc_require_checkout_before_schedule();

create function public.get_synthetic_checkout_status(p_id uuid)
returns table(status text,fee_paisa bigint,hold_until timestamptz,animal_name text)
language sql stable security definer set search_path='' as $$
  select case when a.status='scheduled' and t.confirmed_at is not null then 'confirmed_test'
     when a.status<>'requested' then 'closed_test'
     when t.hold_until<=now() then 'expired_test'
     when t.reconciled_at is not null then 'awaiting_doctor_test' else 'awaiting_payment_test' end,
     t.fee_paisa,t.hold_until,t.animal_snapshot->>'name'
  from private.vc_checkout_tests t join public.vet_appointments a on a.id=t.appointment_id
  where a.id=p_id and auth.uid() in (a.requester_id,a.veterinarian_user_id)
    and private.vc_checkout_test_customer(auth.uid());
$$;
revoke all on function public.get_synthetic_checkout_status(uuid) from public, anon, authenticated;
grant execute on function public.get_synthetic_checkout_status(uuid) to authenticated;

commit;
