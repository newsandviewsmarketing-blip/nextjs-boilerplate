-- Replace only the public projection. Never change raw clinics/profiles grants or RLS here.
-- Explicit verification, publication, archival and active-account predicates must all hold.
begin;

create or replace view public.public_clinics
  with (security_barrier=true, security_invoker=false)
as
select c.id,c.slug,c.clinic_name,c.facility_type,c.description,c.city,c.province,c.address,
  c.public_phone,c.public_email,c.website,c.working_hours,c.emergency_service,c.services,c.species,
  true as profile_verified,c.district,c.tehsil,c.logo_url,c.cover_image_url,c.google_maps_url,c.other_cities
from public.clinics c
where c.verification_status='approved'
  and c.is_published is true
  and c.archived_at is null
  and exists(select 1 from public.profiles p where p.id=c.owner_id and p.account_status='active');

-- A public directory cannot act as a mutation surface even if old generated grants were broad.
revoke all on public.public_clinics from public, anon, authenticated;
grant select on public.public_clinics to anon, authenticated;

comment on view public.public_clinics is
  'Approved published active clinic directory; pinned public fields only. Base relations, review data and owner IDs are not exposed.';

commit;
