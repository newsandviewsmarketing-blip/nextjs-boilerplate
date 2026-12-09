begin;

-- Public cross-links use only explicitly visible and active affiliations.
-- Both endpoints are themselves approved and currently public.
create view public.public_clinic_veterinarian_affiliations with (security_barrier = true) as
select c.id as clinic_id, c.slug as clinic_slug, c.clinic_name, c.city as clinic_city,
       v.user_id as veterinarian_user_id, v.full_name as veterinarian_name, m.is_primary
from public.clinic_members m
join public.public_clinics c on c.id = m.clinic_id
join public.clinics facility on facility.id = c.id
join public.public_veterinarians v on v.user_id = m.professional_user_id
join public.veterinarian_profiles credential on credential.user_id = v.user_id
where m.membership_status = 'active'
  and m.is_public = true
  and facility.verification_status = 'approved'
  and facility.is_published = true
  and facility.archived_at is null
  and c.profile_verified
  and v.profile_verified
  and v.pvmc_verified
  and nullif(btrim(credential.pvmc_number), '') is not null;

revoke all on public.public_clinic_veterinarian_affiliations from public, anon, authenticated;
grant select on public.public_clinic_veterinarian_affiliations to anon, authenticated;

comment on view public.public_clinic_veterinarian_affiliations is
  'Navigation-only cross-links between approved public clinic and opted-in veterinarian profiles. Not an availability or booking assertion.';

commit;
