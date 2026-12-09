begin;

create table public.customer_locations (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  latitude numeric(8,5) not null check (latitude between -90 and 90),
  longitude numeric(8,5) not null check (longitude between -180 and 180)
);
alter table public.customer_locations enable row level security;
revoke all on public.customer_locations from public, anon, authenticated;
grant select, insert, update, delete on public.customer_locations to authenticated;
create policy customer_location_owner on public.customer_locations
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.is_account_active()))
  with check (user_id = (select auth.uid()) and (select public.is_account_active()));

-- Retain the existing clinical animal identity when upgrading an installed pilot.
create table if not exists public.clinical_animals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id),
  name text not null check (char_length(name) between 1 and 160),
  species text not null check (species in ('Dog','Cat','Rabbit','Pet birds','Broiler','Layer','Breeder','Turkey','Duck','Quail','Cattle','Buffalo','Sheep','Goat','Camel','Horse','Donkey','Mule','Fish','Shrimp','Wildlife / zoo animal')),
  breed text not null default '' check (char_length(breed) <= 160),
  created_at timestamptz not null default now()
);
alter table public.clinical_animals enable row level security;
revoke all on public.clinical_animals from public, anon;
grant select on public.clinical_animals to authenticated;
grant insert (owner_id, name, species, breed) on public.clinical_animals to authenticated;
drop policy if exists own_animals on public.clinical_animals;
drop policy if exists register_animal on public.clinical_animals;
create policy own_animals on public.clinical_animals for select to authenticated
  using (owner_id = (select auth.uid()) and (select public.is_account_active()));
create policy register_animal on public.clinical_animals for insert to authenticated
  with check (owner_id = (select auth.uid()) and (select public.is_account_active()));
create index if not exists clinical_animals_owner_idx on public.clinical_animals(owner_id);

alter table public.product_inquiries
  add column if not exists requested_quantity integer check (requested_quantity between 1 and 100000),
  add column if not exists delivery_city text check (char_length(delivery_city) <= 120),
  add column if not exists delivery_address text check (char_length(delivery_address) <= 300);

alter table public.vet_appointments
  add column customer_animal_id uuid references public.clinical_animals(id) on delete set null;

create function public.request_veterinarian_appointment_for_animal(
  p_veterinarian_user_id uuid, p_idempotency_key uuid, p_starts_on date, p_starts_at time,
  p_booking_mode text, p_contact_name text, p_contact_email text,
  p_contact_phone text, p_animal_id uuid, p_reason text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  selected_species text;
  appointment_id uuid;
begin
  select species into selected_species from public.clinical_animals
    where id = p_animal_id and owner_id = auth.uid() and public.is_account_active() for share;
  if not found then raise exception 'Choose an animal from your own account.'; end if;

  appointment_id := public.request_veterinarian_appointment(
    p_veterinarian_user_id, p_idempotency_key, p_starts_on, p_starts_at,
    p_booking_mode, p_contact_name, p_contact_email, p_contact_phone, selected_species, p_reason
  );

  update public.vet_appointments set customer_animal_id = p_animal_id
    where id = appointment_id and requester_id = auth.uid()
      and customer_animal_id is null and vet_appointments.animal_species = selected_species;
  if not found and not exists (
    select 1 from public.vet_appointments
      where id = appointment_id and requester_id = auth.uid() and customer_animal_id = p_animal_id
  ) then raise exception 'This booking does not match the selected animal.'; end if;
  return appointment_id;
end;
$$;
revoke all on function public.request_veterinarian_appointment_for_animal(uuid,uuid,date,time,text,text,text,text,uuid,text) from public, anon;
grant execute on function public.request_veterinarian_appointment_for_animal(uuid,uuid,date,time,text,text,text,text,uuid,text) to authenticated;

commit;
