-- REVIEW ONLY. Isolated clinical preview after all three clinical candidate files and synthetic checkout.
begin;
create table private.clinical_published_test_visits (
  encounter_id uuid primary key references public.clinical_encounters(id) on delete restrict,
  summary text not null check(char_length(btrim(summary)) between 1 and 2000),
  vaccination_label text check(char_length(btrim(vaccination_label)) between 1 and 120),
  vaccination_date date,
  published_at timestamptz not null default now(),
  check ((vaccination_label is null)=(vaccination_date is null)),
  check (vaccination_date is null or vaccination_date between date '1900-01-01' and current_date)
);
alter table private.clinical_published_test_visits enable row level security;
revoke all on private.clinical_published_test_visits from public,anon,authenticated,service_role;

create function public.list_my_test_visit_work()
returns table(appointment_id uuid,animal_name text,species text,starts_at timestamptz,published_id uuid)
language sql stable security definer set search_path='' as $$
  select a.id,p.name,p.species,a.starts_at,v.encounter_id
  from public.vet_appointments a
  join private.clinical_test_checkout_animals l on l.appointment_id=a.id
  join private.vc_checkout_tests c on c.appointment_id=a.id
  join public.clinical_animals p on p.id=l.animal_id
  join public.clinical_species_grants g on g.veterinarian_id=a.veterinarian_user_id and g.species=p.species
  left join public.clinical_encounters e on e.appointment_id=a.id and e.animal_id=p.id and e.veterinarian_id=auth.uid()
  left join private.clinical_published_test_visits v on v.encounter_id=e.id
  where a.veterinarian_user_id=auth.uid() and g.status='approved'
    and (a.status::text in ('scheduled','completed')) and a.starts_at<=now() and c.confirmed_at is not null
    and p.owner_id=l.owner_at_booking and l.owner_at_booking=a.requester_id and p.lifecycle='active'
    and p.species=private.clinical_checkout_species(a.animal_species)
    and private.vc_checkout_test_customer(a.requester_id)
    and private.vc_checkout_test_customer(auth.uid())
    and private.veterinarian_has_active_credential(auth.uid())
  order by a.starts_at desc,a.id limit 25
$$;

create function public.publish_my_test_visit(p_appointment uuid,p_summary text,p_vaccine_label text,p_vaccine_date date)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  a public.vet_appointments%rowtype;
  l private.clinical_test_checkout_animals%rowtype;
  p public.clinical_animals%rowtype;
  u uuid:=auth.uid();
  v_encounter uuid;
  v_saved private.clinical_published_test_visits%rowtype;
  v_summary text:=btrim(p_summary);
  v_label text:=nullif(btrim(p_vaccine_label),'');
begin
  if not private.vc_checkout_test_customer(u) or not private.veterinarian_has_active_credential(u)
    then raise exception 'Authorized test veterinarian required'; end if;
  select * into a from public.vet_appointments
    where id=p_appointment and veterinarian_user_id=u for update;
  if not found or a.status::text not in ('scheduled','completed') or a.starts_at>clock_timestamp()
    or not private.vc_checkout_test_customer(a.requester_id)
    then raise exception 'Visit not available'; end if;
  perform 1 from private.vc_checkout_tests where appointment_id=a.id and confirmed_at is not null for share;
  if not found then raise exception 'Confirmed synthetic payment and appointment required'; end if;
  select * into l from private.clinical_test_checkout_animals where appointment_id=a.id;
  if not found or l.owner_at_booking<>a.requester_id then raise exception 'Linked animal required'; end if;
  select * into p from public.clinical_animals where id=l.animal_id for share;
  if not found or p.owner_id<>l.owner_at_booking or p.lifecycle<>'active'
    or p.species is distinct from private.clinical_checkout_species(a.animal_species)
    then raise exception 'Animal is no longer eligible for this visit'; end if;
  perform 1 from public.clinical_species_grants g
    where g.veterinarian_id=u and g.species=p.species and g.status='approved' for share;
  if not found then raise exception 'Exact approved species grant required'; end if;
  if v_summary is null or char_length(v_summary) not between 1 and 2000
    or (v_label is null)<>(p_vaccine_date is null) or char_length(v_label)>120
    or p_vaccine_date<date '1900-01-01' or p_vaccine_date>current_date then
    raise exception 'Invalid visit record';
  end if;
  select pv.* into v_saved from private.clinical_published_test_visits pv
    join public.clinical_encounters e on e.id=pv.encounter_id
    where e.appointment_id=a.id and e.animal_id=p.id;
  if found then
    if v_saved.summary=v_summary and v_saved.vaccination_label is not distinct from v_label
      and v_saved.vaccination_date is not distinct from p_vaccine_date then return v_saved.encounter_id; end if;
    raise exception 'Published visit is immutable; corrections require a separate record';
  end if;
  if exists(select 1 from public.clinical_encounters e where e.appointment_id=a.id and e.animal_id=p.id)
    then raise exception 'An existing visit record must not be overwritten'; end if;
  insert into public.clinical_encounters(appointment_id,animal_id,veterinarian_id,owner_id,fields)
    values(a.id,p.id,u,l.owner_at_booking,jsonb_build_object('source','synthetic_visit_preview'))
    returning id into v_encounter;
  insert into private.clinical_published_test_visits(encounter_id,summary,vaccination_label,vaccination_date)
    values(v_encounter,v_summary,v_label,p_vaccine_date);
  return v_encounter;
end;
$$;

create function public.get_my_test_visit_record(p_encounter uuid)
returns table(id uuid,summary text,vaccination_label text,vaccination_date date,published_at timestamptz)
language sql stable security definer set search_path='' as $$
  select v.encounter_id,v.summary,v.vaccination_label,v.vaccination_date,v.published_at
  from private.clinical_published_test_visits v
  join public.clinical_encounters e on e.id=v.encounter_id
  where v.encounter_id=p_encounter and private.vc_checkout_test_customer(auth.uid())
    and (e.owner_id=auth.uid() or (e.veterinarian_id=auth.uid() and private.veterinarian_has_active_credential(auth.uid())))
$$;
revoke all on function public.list_my_test_visit_work(),public.publish_my_test_visit(uuid,text,text,date),
  public.get_my_test_visit_record(uuid) from public,anon,authenticated,service_role;
grant execute on function public.list_my_test_visit_work(),public.publish_my_test_visit(uuid,text,text,date),
  public.get_my_test_visit_record(uuid) to authenticated;
create or replace function public.list_my_animal_history_preview(p_animal uuid,p_offset integer default 0)
returns table(event_id uuid,event_type text,event_time timestamptz,event_status text)
language sql stable security definer set search_path='' as $$
  select e.event_id,e.event_type,e.event_time,e.event_status from (
    select a.id event_id,'appointment' event_type,a.starts_at event_time,a.status::text event_status
      from private.clinical_test_checkout_animals link join public.vet_appointments a on a.id=link.appointment_id
      where link.animal_id=p_animal and link.owner_at_booking=auth.uid()
    union all
    select c.id,case when pv.encounter_id is null then 'clinical_record' else 'published_test_visit' end,
      coalesce(pv.published_at,c.created_at),case when pv.encounter_id is null then 'retained' else 'published' end
      from public.clinical_encounters c left join private.clinical_published_test_visits pv on pv.encounter_id=c.id where c.animal_id=p_animal and c.owner_id=auth.uid()
  ) e
  where exists(select 1 from public.clinical_animals p where p.id=p_animal and p.owner_id=auth.uid())
    and exists(select 1 from public.profiles p where p.id=auth.uid() and p.account_status='active')
  order by e.event_time desc,e.event_type,e.event_id
  limit 26 offset greatest(0,least(coalesce(p_offset,0),10000))
$$;

commit;
