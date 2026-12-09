-- Private editorial references; no marketplace or publication changes.
create table if not exists public.product_editor_master_references (
 product_id uuid primary key references public.products(id) on delete restrict,
 category_id uuid references public.master_data_items(id) on delete restrict,
 brand_id uuid references public.master_data_items(id) on delete restrict,
 generic_id uuid references public.generic_substances(id) on delete restrict,
 updated_by uuid not null references public.profiles(id) on delete restrict,
 updated_at timestamptz not null default now()
);
alter table public.product_editor_master_references enable row level security;
revoke all on public.product_editor_master_references from public,anon,authenticated;
create or replace function public.can_edit_product_master_reference(p_product uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(public.is_account_active(),false) and exists(
 select 1 from public.products p left join public.companies c on c.id=p.company_id or (p.company_id is null and c.legacy_company_user_id=p.company_user_id)
 where p.id=p_product and (public.has_admin_permission('products.manage') or (c.id is not null and public.company_has_permission(c.id,'products.manage')))
 );
$$;
create or replace function public.get_product_editor_master_references(p_product uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.can_edit_product_master_reference(p_product),false) then raise exception 'Reference access denied' using errcode='42501'; end if;
 return jsonb_build_object(
 'links',coalesce((select to_jsonb(r)-'updated_by' from public.product_editor_master_references r where r.product_id=p_product),'{}'::jsonb),
 'categories',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label) order by x.label) from (select id,label from public.master_data_items where category='product_category' and is_active order by label limit 500)x),'[]'::jsonb),
 'brands',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'label',x.label) order by x.label) from (select id,label from public.master_data_items where category='product_brand' and is_active order by label limit 500)x),'[]'::jsonb),
 'generics',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'label',x.canonical_name) order by x.canonical_name) from (select id,canonical_name from public.generic_substances where verification_status='approved' and record_status='active' and merged_into_id is null order by canonical_name limit 500)x),'[]'::jsonb),
 'ingredients',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'generic_id',i.substance_id,'variant_id',i.variant_id,'label',s.canonical_name,'status',i.verification_status) order by i.sequence,i.id) from public.product_ingredients i join public.generic_substances s on s.id=i.substance_id where i.product_id=p_product),'[]'::jsonb),
 'variants',coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'label',coalesce(nullif(v.sku,''),nullif(v.pack_size,''),'Variant')) order by v.created_at,v.id) from public.product_variants v where v.product_id=p_product),'[]'::jsonb)
 );
end; $$;
create or replace function public.save_product_editor_master_references(p_product uuid,p_category uuid,p_brand uuid,p_generic uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not coalesce(public.can_edit_product_master_reference(p_product),false) then raise exception 'Reference access denied' using errcode='42501'; end if;
 if p_category is not null and not exists(select 1 from public.master_data_items where id=p_category and category='product_category' and is_active) then raise exception 'Invalid category reference'; end if;
 if p_brand is not null and not exists(select 1 from public.master_data_items where id=p_brand and category='product_brand' and is_active) then raise exception 'Invalid brand reference'; end if;
 if p_generic is not null and not exists(select 1 from public.generic_substances where id=p_generic and verification_status='approved' and record_status='active' and merged_into_id is null) then raise exception 'Invalid generic reference'; end if;
 insert into public.product_editor_master_references(product_id,category_id,brand_id,generic_id,updated_by) values(p_product,p_category,p_brand,p_generic,auth.uid())
 on conflict(product_id) do update set category_id=excluded.category_id,brand_id=excluded.brand_id,generic_id=excluded.generic_id,updated_by=auth.uid(),updated_at=now();
end; $$;
revoke all on function public.can_edit_product_master_reference(uuid),public.get_product_editor_master_references(uuid),public.save_product_editor_master_references(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.get_product_editor_master_references(uuid),public.save_product_editor_master_references(uuid,uuid,uuid,uuid) to authenticated;
notify pgrst,'reload schema';
