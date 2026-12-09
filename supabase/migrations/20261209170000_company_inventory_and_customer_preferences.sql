begin;
-- Additive closure: private stock counts by canonical product/company and narrowly scoped customer preferences.
create unique index if not exists vc_products_id_company_id_uq on public.products(id,company_id);
create table if not exists public.company_product_inventory (
  product_id uuid primary key,
  company_id uuid not null references public.companies(id),
  quantity integer not null check(quantity between 0 and 1000000000),
  stock_unit text not null check(stock_unit in ('unit','pack','box','bottle','bag','carton')),
  revision integer not null default 1 check(revision>0),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles(id) on delete set null,
  foreign key(product_id,company_id) references public.products(id,company_id) on delete cascade
);
alter table public.company_product_inventory enable row level security;
revoke all on public.company_product_inventory from public,anon,authenticated;
grant select on public.company_product_inventory to authenticated;
create index if not exists vc_inventory_company_idx on public.company_product_inventory(company_id);
drop policy if exists vc_inventory_read on public.company_product_inventory;
create policy vc_inventory_read on public.company_product_inventory for select to authenticated using(
  public.company_has_permission(company_id,'products.manage') or
  (public.is_account_active() and public.has_admin_permission('products.manage'))
);
create or replace function public.save_company_product_inventory(p_company uuid,p_product uuid,p_quantity integer,p_unit text,p_expected_revision integer)
returns integer language plpgsql security definer set search_path='' as $fn$
declare old_revision integer; new_revision integer;
begin
 if not coalesce(public.company_has_permission(p_company,'products.manage') or (public.is_account_active() and public.has_admin_permission('products.manage')),false) then raise exception 'Inventory access denied' using errcode='42501'; end if;
 if p_quantity is null or p_quantity<0 or p_quantity>1000000000 or p_unit is null or p_unit not in ('unit','pack','box','bottle','bag','carton') or p_expected_revision is null or p_expected_revision<0 then raise exception 'Invalid stock quantity or unit'; end if;
 perform 1 from public.products p join public.companies c on c.id=p.company_id where p.id=p_product and p.company_id=p_company and c.record_status='active' for update of p;
 if not found then raise exception 'Product is outside company scope' using errcode='42501'; end if;
 select revision into old_revision from public.company_product_inventory where product_id=p_product;
 if coalesce(old_revision,0)<>p_expected_revision then raise exception 'Inventory changed. Reload before saving.' using errcode='40001'; end if;
 insert into public.company_product_inventory(product_id,company_id,quantity,stock_unit,revision,updated_by)
 values(p_product,p_company,p_quantity,p_unit,1,auth.uid())
 on conflict(product_id) do update set quantity=excluded.quantity,stock_unit=excluded.stock_unit,revision=company_product_inventory.revision+1,updated_at=now(),updated_by=auth.uid()
 returning revision into new_revision;
 return new_revision;
end;$fn$;
revoke all on function public.save_company_product_inventory(uuid,uuid,integer,text,integer) from public,anon,authenticated;
grant execute on function public.save_company_product_inventory(uuid,uuid,integer,text,integer) to authenticated;
-- Customer preferences can be updated after email verification without opening reviewed provider credentials.
create or replace function public.save_customer_preferences(p_customer_type text,p_animal_interest text)
returns void language plpgsql security definer set search_path='' as $fn$
declare uid uuid:=auth.uid();
begin
 if uid is null or not public.is_account_active(uid) or not exists(select 1 from public.profiles where id=uid and primary_role='user') or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Customer access denied' using errcode='42501'; end if;
 if p_customer_type is null or length(btrim(p_customer_type)) not between 1 and 180 or length(coalesce(p_animal_interest,''))>180 or concat(p_customer_type,p_animal_interest) ~ '[<>[:cntrl:]]' then raise exception 'Invalid customer preferences'; end if;
 insert into public.registration_profile_details(user_id,category_details) values(uid,jsonb_build_object('customer_type',btrim(p_customer_type),'animal_interest',btrim(coalesce(p_animal_interest,''))))
 on conflict(user_id) do update set category_details=registration_profile_details.category_details||excluded.category_details;
end;$fn$;
revoke all on function public.save_customer_preferences(text,text) from public,anon,authenticated;
grant execute on function public.save_customer_preferences(text,text) to authenticated;
notify pgrst,'reload schema';
commit;
