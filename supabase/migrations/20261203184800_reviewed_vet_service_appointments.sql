begin;

-- New offers and new reviews only. No existing booking is rewritten.
alter table public.vet_appointments
  add column service_offer_id uuid,
  add column service_offer_snapshot jsonb;
alter table public.vet_appointments add constraint vet_appointment_offer_snapshot_pair
  check ((service_offer_id is null) = (service_offer_snapshot is null));

create table public.vet_practice_service_scope_reviews (
  service_item_id uuid not null references public.vet_practice_service_items(id) on delete cascade,
  species text not null check (char_length(species) between 1 and 80),
  status text not null check (status in ('approved','revoked')),
  review_snapshot jsonb not null,
  reviewer_id uuid not null references public.profiles(id) on delete restrict,
  reviewer_note text not null check (char_length(btrim(reviewer_note)) between 25 and 1000),
  reviewed_at timestamptz not null default now(),
  primary key (service_item_id,species)
);
alter table public.vet_practice_service_scope_reviews enable row level security;
revoke all on table public.vet_practice_service_scope_reviews from public, anon, authenticated;

create function public.review_vet_practice_service_scope(p_offer_id uuid,p_species text,p_decision text,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare v_actor uuid := auth.uid(); v_offer public.vet_practice_service_items%rowtype;
begin
  if v_actor is null or not coalesce(public.has_admin_permission('regulatory.review'),false) then
    raise exception 'Regulatory review permission is required';
  end if;
  if p_species is null or p_decision is null or p_decision not in ('approved','revoked') or coalesce(char_length(btrim(p_reason)),0) not between 25 and 1000 then
    raise exception 'Select a decision and document the reason (25 to 1000 characters)';
  end if;
  select * into v_offer from public.vet_practice_service_items where id=p_offer_id for share;
  if not found or v_offer.veterinarian_user_id=v_actor then
    raise exception 'Service not found or you cannot review your own service';
  end if;
  if p_decision='approved' then
    if not v_offer.is_active or v_offer.delivery_mode<>'online' or v_offer.price_mode<>'exact'
       or v_offer.fee_pkr is null or not (p_species=any(v_offer.species))
       or not exists(select 1 from public.public_veterinarians v where v.user_id=v_offer.veterinarian_user_id) then
      raise exception 'The active service, animal and veterinarian must be eligible for review';
    end if;
  elsif not exists(select 1 from public.vet_practice_service_scope_reviews r
                    where r.service_item_id=p_offer_id and r.species=p_species) then
    raise exception 'There is no review to revoke';
  end if;
  insert into public.vet_practice_service_scope_reviews(service_item_id,species,status,review_snapshot,reviewer_id,reviewer_note)
  values(p_offer_id,p_species,p_decision,jsonb_build_array(v_offer.service_name,v_offer.sector,v_offer.categories,v_offer.species,v_offer.delivery_mode,v_offer.price_mode,v_offer.fee_pkr,v_offer.is_active),v_actor,btrim(p_reason))
  on conflict(service_item_id,species) do update set status=excluded.status,review_snapshot=excluded.review_snapshot,
      reviewer_id=excluded.reviewer_id,reviewer_note=excluded.reviewer_note,reviewed_at=now();
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(v_actor,'vet_service_scope.'||p_decision,'vet_practice_service',p_offer_id,jsonb_build_object('species',p_species));
end
$$;
revoke all on function public.review_vet_practice_service_scope(uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.review_vet_practice_service_scope(uuid,text,text,text) to authenticated;

create function public.list_vet_practice_service_scope_queue()
returns table(offer_id uuid, provider_name text, service_name text, species text, review_state text)
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not coalesce(public.has_admin_permission('regulatory.review'),false) then
    raise exception 'Regulatory review permission is required';
  end if;
  return query
    select s.id,p.full_name,s.service_name,offered.animal,
      case when r.status='approved' and r.review_snapshot is distinct from jsonb_build_array(s.service_name,s.sector,s.categories,s.species,s.delivery_mode,s.price_mode,s.fee_pkr,s.is_active) then 'changed'
           else coalesce(r.status,'pending') end
    from public.vet_practice_service_items s join public.profiles p on p.id=s.veterinarian_user_id
    cross join lateral unnest(s.species) as offered(animal)
    left join public.vet_practice_service_scope_reviews r on r.service_item_id=s.id and r.species=offered.animal
    where s.delivery_mode='online' and s.price_mode='exact'
      and s.veterinarian_user_id<>auth.uid()
      and (r.status is not null or (s.is_active and exists(select 1 from public.public_veterinarians v where v.user_id=s.veterinarian_user_id)))
    order by (case when r.status='approved' and r.review_snapshot=jsonb_build_array(s.service_name,s.sector,s.categories,s.species,s.delivery_mode,s.price_mode,s.fee_pkr,s.is_active) then 1 else 0 end), s.created_at desc
    limit 150;
end
$$;
revoke all on function public.list_vet_practice_service_scope_queue() from public, anon, authenticated;
grant execute on function public.list_vet_practice_service_scope_queue() to authenticated;

-- Only publish metadata for an approved specific animal on an exact-price online offer.
create view public.public_reviewed_vet_service_offers with (security_barrier=true) as
select s.id, s.veterinarian_user_id, s.service_name, s.sector, r.species, s.fee_pkr,
       encode(sha256(convert_to((jsonb_build_array(s.service_name,s.sector,s.categories,s.species,s.delivery_mode,s.price_mode,s.fee_pkr,s.is_active))::text,'UTF8')),'hex') as revision
from public.vet_practice_service_items s
join public.public_veterinarian_appointment_offers v on v.user_id=s.veterinarian_user_id
join public.vet_practice_service_scope_reviews r on r.service_item_id=s.id
where s.is_active and s.delivery_mode='online' and s.price_mode='exact' and s.fee_pkr is not null
  and r.status='approved' and r.species=any(s.species) and r.review_snapshot=jsonb_build_array(s.service_name,s.sector,s.categories,s.species,s.delivery_mode,s.price_mode,s.fee_pkr,s.is_active);
revoke all on table public.public_reviewed_vet_service_offers from public, anon, authenticated;
grant select on table public.public_reviewed_vet_service_offers to anon, authenticated;

create or replace function public.request_reviewed_vet_service_appointment(
  p_veterinarian_user_id uuid,
  p_idempotency_key uuid,
  p_starts_on date,
  p_starts_at time,
  p_offer_id uuid,
  p_expected_revision text,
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
  v_offer public.vet_practice_service_items%rowtype;
  v_review public.vet_practice_service_scope_reviews%rowtype;
  v_existing public.vet_appointments%rowtype;
  v_availability public.veterinarian_appointment_availability%rowtype;
  v_exception record;
  v_duration integer;
  v_fee numeric(12,2);
  v_start timestamptz;
  v_end timestamptz;
  v_is_closed boolean := false;
  v_enabled boolean := false;
  v_opens time;
  v_closes time;
  v_break_start time;
  v_break_end time;
begin
  if v_requester is null or not exists(select 1 from public.profiles p where p.id=v_requester and p.account_status='active') then raise exception 'An active account is required'; end if;
  if p_veterinarian_user_id is null or p_idempotency_key is null or p_starts_on is null or p_starts_at is null then
    raise exception 'Veterinarian, request key and requested time are required';
  end if;
  if p_veterinarian_user_id=v_requester then raise exception 'You cannot book an appointment with your own profile'; end if;
  select * into v_existing from public.vet_appointments
   where requester_id=v_requester and idempotency_key=p_idempotency_key;
  if found then
    if v_existing.veterinarian_user_id is distinct from p_veterinarian_user_id
       or v_existing.service_offer_id is distinct from p_offer_id
       or v_existing.animal_species is distinct from p_animal_species
       or v_existing.starts_at is distinct from ((p_starts_on+p_starts_at) at time zone 'Asia/Karachi') then
      raise exception 'This request key is already bound to another booking';
    end if;
    return v_existing.id;
  end if;
  if p_offer_id is null or p_expected_revision is null or p_animal_species is null then
    raise exception 'Select a reviewed service and animal';
  end if;
  select * into v_offer from public.vet_practice_service_items
  where id=p_offer_id and veterinarian_user_id=p_veterinarian_user_id
    and is_active and delivery_mode='online' and price_mode='exact' and fee_pkr is not null
  for share;
  if not found then raise exception 'This service is not available for online appointment requests'; end if;
  select * into v_review from public.vet_practice_service_scope_reviews
  where service_item_id=p_offer_id and species=p_animal_species and status='approved' for share;
  if not found or not (p_animal_species=any(v_offer.species))
     or v_review.review_snapshot is distinct from jsonb_build_array(v_offer.service_name,v_offer.sector,v_offer.categories,v_offer.species,v_offer.delivery_mode,v_offer.price_mode,v_offer.fee_pkr,v_offer.is_active) then
    raise exception 'This service is not approved for the selected animal';
  end if;
  if p_expected_revision is distinct from encode(sha256(convert_to((jsonb_build_array(v_offer.service_name,v_offer.sector,v_offer.categories,v_offer.species,v_offer.delivery_mode,v_offer.price_mode,v_offer.fee_pkr,v_offer.is_active))::text,'UTF8')),'hex') then
    raise exception 'Service details changed. Reload the offer and review its current price';
  end if;
  if nullif(btrim(p_contact_name),'') is null or char_length(btrim(p_contact_name))>160 then raise exception 'A valid contact name is required'; end if;
  if coalesce(nullif(btrim(p_contact_email),''),'')='' and coalesce(nullif(btrim(p_contact_phone),''),'')='' then
    raise exception 'Provide an email address or phone number';
  end if;
  if char_length(coalesce(p_contact_email,''))>254 or char_length(coalesce(p_contact_phone,''))>40 then
    raise exception 'Contact details are too long';
  end if;
  if nullif(btrim(p_reason),'') is null or char_length(btrim(p_reason))>2000 then raise exception 'Appointment reason is required'; end if;
  if p_starts_on < (now() at time zone 'Asia/Karachi')::date or p_starts_on > (now() at time zone 'Asia/Karachi')::date + 90 then raise exception 'Choose a date within the next 90 days'; end if;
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
  v_fee := v_offer.fee_pkr;
  insert into public.vet_appointments(
    requester_id,veterinarian_user_id,starts_at,ends_at,timezone,status,duration_minutes,fee_pkr,
    booking_mode,contact_name,contact_email,contact_phone,animal_species,reason,idempotency_key,service_offer_id,service_offer_snapshot
  ) values (
    v_requester,p_veterinarian_user_id,v_start,v_end,'Asia/Karachi','requested',v_duration,coalesce(v_fee,0),
    'online',left(btrim(p_contact_name),160),nullif(btrim(p_contact_email),''),nullif(btrim(p_contact_phone),''),
    nullif(left(btrim(coalesce(p_animal_species,'')),80),''),btrim(p_reason),p_idempotency_key,p_offer_id,
    jsonb_build_object('name',v_offer.service_name,'sector',v_offer.sector,'species',p_animal_species,'delivery','online','fee_pkr',v_fee,'currency','PKR','revision',p_expected_revision)
  ) on conflict (requester_id,idempotency_key) where idempotency_key is not null do nothing;
  select * into v_existing from public.vet_appointments
   where requester_id=v_requester and idempotency_key=p_idempotency_key;
  if found then
    if v_existing.veterinarian_user_id is distinct from p_veterinarian_user_id
       or v_existing.service_offer_id is distinct from p_offer_id
       or v_existing.animal_species is distinct from p_animal_species
       or v_existing.starts_at is distinct from ((p_starts_on+p_starts_at) at time zone 'Asia/Karachi') then
      raise exception 'This request key is already bound to another booking';
    end if;
    return v_existing.id;
  end if;
  raise exception 'The appointment request could not be saved';
end;
$$;
revoke all on function public.request_reviewed_vet_service_appointment(uuid,uuid,date,time,uuid,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.request_reviewed_vet_service_appointment(uuid,uuid,date,time,uuid,text,text,text,text,text,text) to authenticated;

-- Recheck before confirmation of a newly requested selected service only.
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
  if v_appointment.service_offer_id is not null and not exists (
    select 1 from public.public_reviewed_vet_service_offers offer
    where offer.id=v_appointment.service_offer_id
      and offer.veterinarian_user_id=v_actor
      and offer.species=v_appointment.animal_species
      and offer.revision=v_appointment.service_offer_snapshot->>'revision'
  ) then raise exception 'This service no longer matches the reviewed offer; request a new appointment'; end if;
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

commit;
