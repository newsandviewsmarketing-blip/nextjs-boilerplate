begin;

create table if not exists public.vet_practice_service_items (
  id uuid primary key default gen_random_uuid(),
  veterinarian_user_id uuid not null references public.veterinarian_profiles(user_id) on delete cascade,
  service_name text not null check (
    char_length(service_name) between 3 and 100
    and service_name = btrim(service_name)
    and service_name !~ '[[:cntrl:]]'
  ),
  sector text not null,
  specialty text not null,
  specialty_other text,
  constraint vet_practice_service_items_sector_specialty_check check (
    (sector = 'pets' and specialty in ('surgery', 'medicine', 'nutrition', 'preventive_care', 'other'))
    or     (sector = 'poultry' and specialty in ('flock_health', 'consultancy', 'nutrition', 'biosecurity', 'other'))
    or     (sector = 'dairy' and specialty in ('herd_health', 'reproduction', 'vaccination', 'nutrition', 'other'))
    or     (sector = 'livestock' and specialty in ('herd_health', 'medicine', 'reproduction', 'vaccination', 'nutrition', 'other'))
    or     (sector = 'aquaculture' and specialty in ('fish_health', 'production_advisory', 'water_quality', 'nutrition', 'other'))
    or     (sector = 'agriculture' and specialty in ('farm_advisory', 'farm_management', 'biosecurity', 'other'))
    or     (sector = 'other' and specialty in ('other'))
  ),
  constraint vet_practice_service_items_other_check check (
    (specialty <> 'other' and specialty_other is null)
    or (specialty = 'other' and specialty_other is not null
        and char_length(specialty_other) between 3 and 60
        and specialty_other = btrim(specialty_other)
        and specialty_other !~ '[[:cntrl:]]')
  ),
  delivery_mode text not null check (delivery_mode in ('online','clinic','on_site')),
  price_mode text not null check (price_mode in ('exact','quote')),
  fee_pkr numeric(10,2),
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  check (
    (price_mode = 'quote' and fee_pkr is null)
    or (price_mode = 'exact' and fee_pkr is not null and fee_pkr between 0 and 99999999.99)
  )
);

create index if not exists vet_practice_service_items_owner_created_idx
  on public.vet_practice_service_items (veterinarian_user_id, created_at desc);

alter table public.vet_practice_service_items enable row level security;
revoke all on public.vet_practice_service_items from public, anon, authenticated;
grant select on public.vet_practice_service_items to authenticated;
grant insert (veterinarian_user_id,service_name,sector,specialty,specialty_other,delivery_mode,price_mode,fee_pkr,is_active),
      update (service_name,sector,specialty,specialty_other,delivery_mode,price_mode,fee_pkr,is_active)
  on public.vet_practice_service_items to authenticated;

create policy vet_practice_service_items_owner_read on public.vet_practice_service_items
  for select to authenticated
  using (veterinarian_user_id = (select auth.uid()) and (select public.is_account_active()) and (select public.has_account_role('veterinarian')));

create policy vet_practice_service_items_owner_add on public.vet_practice_service_items
  for insert to authenticated
  with check (veterinarian_user_id = (select auth.uid()) and (select public.is_account_active()) and (select public.has_account_role('veterinarian')));

create policy vet_practice_service_items_owner_update on public.vet_practice_service_items
  for update to authenticated
  using (veterinarian_user_id = (select auth.uid()) and (select public.is_account_active()) and (select public.has_account_role('veterinarian')))
  with check (veterinarian_user_id = (select auth.uid()) and (select public.is_account_active()) and (select public.has_account_role('veterinarian')));

-- Only the existing reviewed, opted-in veterinary directory may supply the provider.
-- This projection grants no access to inactive items or to private profile/account data.
create view public.public_vet_practice_service_items with (security_barrier = true) as
select s.id, s.veterinarian_user_id, s.service_name, s.sector, s.specialty, s.specialty_other, s.delivery_mode, s.price_mode, s.fee_pkr
from public.vet_practice_service_items s
join public.public_veterinarians v on v.user_id = s.veterinarian_user_id
join public.veterinarian_profiles credential on credential.user_id = s.veterinarian_user_id
where s.is_active and v.profile_verified and v.pvmc_verified
  and nullif(btrim(credential.pvmc_number), '') is not null;

revoke all on public.public_vet_practice_service_items from public, anon, authenticated;
grant select on public.public_vet_practice_service_items to anon, authenticated;

comment on view public.public_vet_practice_service_items is
  'Provider-supplied service catalogue for independently approved and opted-in veterinarians. Catalog fees are informational, not appointment or payment amounts.';

commit;
