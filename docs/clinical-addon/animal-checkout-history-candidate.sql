-- REVIEW ONLY: isolated database after both clinical candidate files and the synthetic checkout migration.
begin;
create table private.clinical_test_checkout_animals (
  appointment_id uuid primary key references private.vc_checkout_tests(appointment_id) on delete restrict,
  animal_id uuid not null references public.clinical_animals(id) on delete restrict,
  owner_at_booking uuid not null references public.profiles(id) on delete restrict,
  linked_at timestamptz not null default now()
);
create index clinical_test_animals_owner_idx on private.clinical_test_checkout_animals(owner_at_booking,animal_id);
alter table private.clinical_test_checkout_animals enable row level security;
revoke all on private.clinical_test_checkout_animals from public,anon,authenticated;

-- Match reviewed offer slugs to exact clinical species, never infer from category alone.
create function private.clinical_checkout_species(p_slug text)
returns text language sql immutable set search_path='' as $$
  select case p_slug when 'dogs' then 'Dog' when 'cats' then 'Cat' when 'rabbits' then 'Rabbit'
     when 'goats' then 'Goat' when 'cattle' then 'Cattle' when 'buffalo' then 'Buffalo' when 'sheep' then 'Sheep' end
$$;
revoke all on function private.clinical_checkout_species(text) from public,anon,authenticated;

create function public.get_my_test_checkout_animals(p_appointment uuid)
returns table(id uuid,name text,birth_date date,is_linked boolean)
language sql stable security definer set search_path='' as $$
  select animal.id,animal.name,animal.birth_date,(existing.animal_id is not null)
  from private.vc_checkout_tests checkout join public.vet_appointments appointment on appointment.id=checkout.appointment_id
  join public.clinical_animals animal on animal.owner_id=appointment.requester_id
  left join private.clinical_test_checkout_animals existing on existing.appointment_id=appointment.id
  where appointment.id=p_appointment and appointment.requester_id=auth.uid()
   and private.vc_checkout_test_customer(auth.uid())
   and animal.species=private.clinical_checkout_species(appointment.animal_species)
   and lower(btrim(animal.name))=lower(btrim(checkout.animal_snapshot->>'name'))
   and (existing.animal_id=animal.id or (existing.animal_id is null and animal.lifecycle='active'
         and appointment.status='requested' and checkout.hold_until>now()))
  order by animal.created_at desc,animal.id limit 25
$$;

create function public.link_my_test_checkout_animal(p_appointment uuid,p_animal uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  a public.vet_appointments%rowtype;
  c private.vc_checkout_tests%rowtype;
  p public.clinical_animals%rowtype;
  l private.clinical_test_checkout_animals%rowtype;
begin
  if not private.vc_checkout_test_customer(auth.uid()) then raise exception 'Test booking unavailable'; end if;
  select * into a from public.vet_appointments where id=p_appointment and requester_id=auth.uid() for update;
  if not found then raise exception 'Test booking unavailable'; end if;
  select * into l from private.clinical_test_checkout_animals where appointment_id=p_appointment;
  if found then
    if l.animal_id=p_animal then return p_animal; end if;
    raise exception 'This booking already has an animal';
  end if;
  select * into c from private.vc_checkout_tests where appointment_id=p_appointment;
  if not found or a.status<>'requested' or c.hold_until<=clock_timestamp() then
    raise exception 'An open test hold is required';
  end if;
  select * into p from public.clinical_animals where id=p_animal and owner_id=auth.uid() for share;
  if not found or p.lifecycle<>'active' or p.species is distinct from private.clinical_checkout_species(a.animal_species)
    or lower(btrim(p.name)) is distinct from lower(btrim(c.animal_snapshot->>'name')) then
    raise exception 'Select a matching animal from your register';
  end if;
  insert into private.clinical_test_checkout_animals(appointment_id,animal_id,owner_at_booking)
  values(p_appointment,p_animal,auth.uid());
  return p_animal;
end;
$$;

-- Metadata only; do not publish clinician notes or prescriptions via this display.
create function public.list_my_animal_history_preview(p_animal uuid,p_offset integer default 0)
returns table(event_id uuid,event_type text,event_time timestamptz,event_status text)
language sql stable security definer set search_path='' as $$
  select e.event_id,e.event_type,e.event_time,e.event_status from (
    select a.id event_id,'appointment' event_type,a.starts_at event_time,a.status::text event_status
      from private.clinical_test_checkout_animals link join public.vet_appointments a on a.id=link.appointment_id
      where link.animal_id=p_animal and link.owner_at_booking=auth.uid()
    union all
    select c.id,'clinical_record',c.created_at,'retained'
      from public.clinical_encounters c where c.animal_id=p_animal and c.owner_id=auth.uid()
  ) e
  where exists(select 1 from public.clinical_animals p where p.id=p_animal and p.owner_id=auth.uid())
    and exists(select 1 from public.profiles p where p.id=auth.uid() and p.account_status='active')
  order by e.event_time desc,e.event_type,e.event_id
  limit 26 offset greatest(0,least(coalesce(p_offset,0),10000))
$$;

revoke all on function public.get_my_test_checkout_animals(uuid),public.link_my_test_checkout_animal(uuid,uuid),
 public.list_my_animal_history_preview(uuid,integer) from public,anon,authenticated;
grant execute on function public.get_my_test_checkout_animals(uuid),public.link_my_test_checkout_animal(uuid,uuid),
 public.list_my_animal_history_preview(uuid,integer) to authenticated;
create function private.vc_require_current_linked_animal()
returns trigger language plpgsql security definer set search_path='' as $$
declare l private.clinical_test_checkout_animals%rowtype;
begin
  if new.status<>'scheduled' or old.status='scheduled' then return new; end if;
  select * into l from private.clinical_test_checkout_animals where appointment_id=new.id;
  if found then
    perform 1 from public.clinical_animals p where p.id=l.animal_id and p.owner_id=l.owner_at_booking
      and p.lifecycle='active' and l.owner_at_booking=new.requester_id
      and p.species=private.clinical_checkout_species(new.animal_species) for share;
    if not found then raise exception 'The linked animal is no longer eligible for this booking'; end if;
  end if;
  return new;
end;
$$;
revoke all on function private.vc_require_current_linked_animal() from public,anon,authenticated;
create trigger vc_guard_linked_test_animal before update of status on public.vet_appointments
 for each row execute function private.vc_require_current_linked_animal();

commit;
