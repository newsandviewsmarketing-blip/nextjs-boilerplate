-- Public views expose only approved directory records. Keep raw account and employer tables private.
alter view public.public_jobs set (security_barrier = true, security_invoker = false);
revoke all on public.public_jobs from public, anon, authenticated;
grant select on public.public_jobs to anon, authenticated;

create or replace view public.public_companies
  with (security_barrier = true, security_invoker = false)
as
select c.user_id, coalesce(c.trade_name, c.company_name) as company_name,
  c.business_type, c.city, c.address, coalesce(c.short_description, c.description) as description,
  c.website, null::text as contact_email, c.logo_url, c.slug, c.legal_name,
  c.cover_image_url, c.year_established, c.country
from public.company_profiles c
join public.profiles p on p.id = c.user_id
where p.account_status = 'active' and c.verification_status = 'approved';

revoke all on public.public_companies from public, anon, authenticated;
grant select on public.public_companies to anon, authenticated;
notify pgrst, 'reload schema';
