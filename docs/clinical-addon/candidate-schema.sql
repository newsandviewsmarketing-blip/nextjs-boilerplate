-- REVIEW ONLY: generate a versioned migration with Supabase CLI after staging validation.
begin;
create table public.clinical_species_grants (
 veterinarian_id uuid not null references public.profiles(id),
 species text not null check(species in ('Dog','Cat','Rabbit','Pet birds','Broiler','Layer','Breeder','Turkey','Duck','Quail','Cattle','Buffalo','Sheep','Goat','Camel','Horse','Donkey','Mule','Fish','Shrimp','Wildlife / zoo animal')),
 status text not null check(status in ('approved','revoked')),
 primary key(veterinarian_id,species)
);
create table public.clinical_animals (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references public.profiles(id),
 name text not null check(char_length(name) between 1 and 160),
 species text not null check(species in ('Dog','Cat','Rabbit','Pet birds','Broiler','Layer','Breeder','Turkey','Duck','Quail','Cattle','Buffalo','Sheep','Goat','Camel','Horse','Donkey','Mule','Fish','Shrimp','Wildlife / zoo animal')),
 breed text not null default '' check(char_length(breed)<=160), created_at timestamptz not null default now()
);
create table public.clinical_encounters (
 id uuid primary key default gen_random_uuid(), appointment_id uuid not null references public.vet_appointments(id),
 animal_id uuid not null references public.clinical_animals(id), veterinarian_id uuid not null references public.profiles(id),
 owner_id uuid not null references public.profiles(id), fields jsonb not null check(jsonb_typeof(fields)='object' and octet_length(fields::text)<=32000),
 created_at timestamptz not null default now(), unique(appointment_id,animal_id)
);
alter table public.clinical_species_grants enable row level security;
alter table public.clinical_animals enable row level security;
alter table public.clinical_encounters enable row level security;
revoke all on public.clinical_species_grants,public.clinical_animals,public.clinical_encounters from public,anon,authenticated;
grant select on public.clinical_species_grants to authenticated;
grant select,insert on public.clinical_animals,public.clinical_encounters to authenticated;
create policy own_grants on public.clinical_species_grants for select to authenticated using(veterinarian_id=(select auth.uid()));
create policy own_animals on public.clinical_animals for select to authenticated using(owner_id=(select auth.uid()));
create policy register_animal on public.clinical_animals for insert to authenticated with check(owner_id=(select auth.uid()));
-- Fail closed: no clinician access or encounter writes until exact animal-to-appointment linkage,
-- credential authorization and field validation are implemented and tested in staging.
revoke insert on public.clinical_encounters from authenticated;
create policy encounter_owner_read on public.clinical_encounters for select to authenticated using(owner_id=(select auth.uid()));
create index clinical_animals_owner_idx on public.clinical_animals(owner_id);
create index clinical_encounters_owner_idx on public.clinical_encounters(owner_id);
create index clinical_encounters_vet_idx on public.clinical_encounters(veterinarian_id);
commit;
