begin;
-- VC-021: canonical ownership, retain historical user linkage only as compatibility data.
-- Reconcile only unambiguous legacy links. Never guess ownership or merge companies.
with unique_links as (
 select legacy_company_user_id,(array_agg(id))[1] company_id
 from public.companies where legacy_company_user_id is not null
 group by legacy_company_user_id having count(*)=1
)
update public.products p set company_id=l.company_id
from unique_links l where p.company_id is null and p.company_user_id=l.legacy_company_user_id;

update public.product_inquiries i set company_id=p.company_id
from public.products p where p.id=i.product_id and i.company_id is null and p.company_id is not null;

alter table public.product_regulatory add column if not exists company_id uuid references public.companies(id);
update public.product_regulatory r set company_id=p.company_id
from public.products p where p.id=r.product_id and r.company_id is null and p.company_id is not null;
alter table public.product_regulatory alter column company_user_id drop not null;
create index if not exists vc_products_company_id_idx on public.products(company_id);
create index if not exists vc_inquiries_company_id_idx on public.product_inquiries(company_id);
create index if not exists vc_regulatory_company_id_idx on public.product_regulatory(company_id);

-- Refuse release rather than hide unresolved records from canonical queries.
do $check$ begin
 if exists(select 1 from public.products where company_id is null)
 or exists(select 1 from public.product_inquiries i join public.products p on p.id=i.product_id where i.company_id is distinct from p.company_id)
 or exists(select 1 from public.product_regulatory r join public.products p on p.id=r.product_id where r.company_id is distinct from p.company_id)
 then raise exception 'VC-021: unresolved canonical catalogue ownership; reconcile before release'; end if;
end $check$;

-- Keep identity immutable for ordinary writes, including users who manage more than one company.
create or replace function vetconnect_private.guard_catalogue_company_identity()
returns trigger language plpgsql set search_path='' as $guard$
begin
 if new.company_id is distinct from old.company_id or new.company_user_id is distinct from old.company_user_id then
   if current_user not in ('postgres','service_role','supabase_admin') then
    raise exception 'Catalogue company identity cannot be reassigned' using errcode='42501';
   end if;
 end if;
 if TG_TABLE_NAME in ('product_inquiries','product_regulatory') then
   if (to_jsonb(new)->>'product_id') is distinct from (to_jsonb(old)->>'product_id')
   and current_user not in ('postgres','service_role','supabase_admin') then
    raise exception 'Catalogue product identity cannot be reassigned' using errcode='42501';
   end if;
 end if;
 return new;
end;$guard$;
drop trigger if exists vc_catalogue_identity_guard on public.products;
create trigger vc_catalogue_identity_guard before update on public.products for each row execute function vetconnect_private.guard_catalogue_company_identity();
drop trigger if exists vc_inquiry_identity_guard on public.product_inquiries;
create trigger vc_inquiry_identity_guard before update on public.product_inquiries for each row execute function vetconnect_private.guard_catalogue_company_identity();
drop trigger if exists vc_regulatory_identity_guard on public.product_regulatory;
create trigger vc_regulatory_identity_guard before update on public.product_regulatory for each row execute function vetconnect_private.guard_catalogue_company_identity();

-- Use canonical permission for operational access; existing moderation policies and triggers remain.
alter policy products_public_owner_or_admin_select on public.products
 using ((verification_status='approved' and is_published) or public.company_has_permission(company_id,'products.manage') or public.is_admin());
alter policy products_owner_or_admin_update on public.products
 using (public.company_has_permission(company_id,'products.manage') or public.is_admin())
 with check (public.company_has_permission(company_id,'products.manage') or public.is_admin());
alter policy products_pending_owner_or_admin_delete on public.products
 using ((public.company_has_permission(company_id,'products.manage') and verification_status<>'approved') or public.is_admin());
alter policy products_verified_company_insert on public.products with check (
 (public.company_has_permission(company_id,'products.manage') and
 exists(select 1 from public.companies c where c.id=products.company_id and c.record_status='active' and c.verification_status='approved' and c.legacy_company_user_id is not distinct from products.company_user_id)
 and verification_status='pending' and not is_published) or public.is_admin());
alter policy inquiries_company_or_admin_update on public.product_inquiries
 using (public.company_has_permission(company_id,'products.manage') or public.is_admin())
 with check (public.company_has_permission(company_id,'products.manage') or public.is_admin());
alter policy inquiries_parties_or_admin_select on public.product_inquiries
 using (requester_id=(select auth.uid()) or public.company_has_permission(company_id,'products.manage') or public.is_admin());
alter policy product_regulatory_owner_or_admin on public.product_regulatory
 using (public.company_has_permission(company_id,'products.manage') or public.is_admin())
 with check (
 (public.company_has_permission(company_id,'products.manage') and exists(
 select 1 from public.products p where p.id=product_regulatory.product_id and p.company_id=product_regulatory.company_id and p.company_user_id is not distinct from product_regulatory.company_user_id))
 or public.is_admin());
commit;
