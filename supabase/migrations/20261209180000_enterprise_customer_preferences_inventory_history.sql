begin;
-- Separate customer choices from registration/credential evidence. Customer workspace
-- use by a verified active account does not confer any provider, staff or company role.
create table if not exists public.customer_workspace_preferences (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 customer_type text not null check (length(btrim(customer_type)) between 1 and 180),
 animal_interest text not null default '' check (length(animal_interest)<=180),
 updated_at timestamptz not null default now()
);
alter table public.customer_workspace_preferences enable row level security;
revoke all on public.customer_workspace_preferences from public,anon,authenticated;
grant select on public.customer_workspace_preferences to authenticated;
drop policy if exists vc_customer_preferences_self on public.customer_workspace_preferences;
create policy vc_customer_preferences_self on public.customer_workspace_preferences for select to authenticated
using (user_id=(select auth.uid()) and (select public.is_account_active()));
-- Only copy explicitly stored customer values. Do not infer or grant roles.
insert into public.customer_workspace_preferences(user_id,customer_type,animal_interest)
select d.user_id,btrim(d.category_details->>'customer_type'),left(btrim(coalesce(d.category_details->>'animal_interest','')),180)
from public.registration_profile_details d join public.profiles p on p.id=d.user_id
where p.primary_role='user' and jsonb_typeof(d.category_details->'customer_type')='string'
 and length(btrim(d.category_details->>'customer_type')) between 1 and 180
 and coalesce(d.category_details->>'customer_type','') !~ '[<>[:cntrl:]]'
 and coalesce(d.category_details->>'animal_interest','') !~ '[<>[:cntrl:]]'
on conflict(user_id) do nothing;
create or replace function public.save_customer_workspace_preferences(p_customer_type text,p_animal_interest text)
returns void language plpgsql security definer set search_path='' as $fn$
declare uid uuid:=auth.uid();
begin
 if uid is null or not public.is_account_active(uid) or not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Customer access denied' using errcode='42501'; end if;
 if p_customer_type is null or length(btrim(p_customer_type)) not between 1 and 180 or length(coalesce(p_animal_interest,''))>180 or concat(p_customer_type,p_animal_interest) ~ '[<>[:cntrl:]]' then raise exception 'Invalid customer preferences'; end if;
 insert into public.customer_workspace_preferences(user_id,customer_type,animal_interest) values(uid,btrim(p_customer_type),btrim(coalesce(p_animal_interest,'')))
 on conflict(user_id) do update set customer_type=excluded.customer_type,animal_interest=excluded.animal_interest,updated_at=now();
end;$fn$;
revoke all on function public.save_customer_workspace_preferences(text,text) from public,anon,authenticated;
grant execute on function public.save_customer_workspace_preferences(text,text) to authenticated;

-- Append-only history of private stock counts. Not an order, warehouse or financial ledger.
-- Snapshot IDs deliberately survive deletion of the source record; no FK cascade erases history.
create table if not exists public.company_inventory_count_history (
 id uuid primary key default gen_random_uuid(), company_id uuid not null, product_id uuid not null,
 event_type text not null check(event_type in ('baseline','created','updated','deleted')),
 previous_quantity integer, quantity integer, previous_unit text, stock_unit text,
 revision integer not null, actor_id uuid, occurred_at timestamptz not null default now(),
 check(previous_quantity is null or previous_quantity>=0),check(quantity is null or quantity>=0)
);
create index if not exists vc_inventory_history_company_product_idx on public.company_inventory_count_history(company_id,product_id,occurred_at desc);
alter table public.company_inventory_count_history enable row level security;
revoke all on public.company_inventory_count_history from public,anon,authenticated;
grant select on public.company_inventory_count_history to authenticated;
drop policy if exists vc_inventory_history_read on public.company_inventory_count_history;
create policy vc_inventory_history_read on public.company_inventory_count_history for select to authenticated using (
 public.company_has_permission(company_id,'products.manage') or (public.is_account_active() and public.has_admin_permission('products.manage')));
insert into public.company_inventory_count_history(company_id,product_id,event_type,quantity,stock_unit,revision,actor_id,occurred_at)
select i.company_id,i.product_id,'baseline',i.quantity,i.stock_unit,i.revision,i.updated_by,i.updated_at from public.company_product_inventory i
where not exists(select 1 from public.company_inventory_count_history h where h.company_id=i.company_id and h.product_id=i.product_id);
create or replace function vetconnect_private.record_inventory_count_history()
returns trigger language plpgsql security definer set search_path='' as $fn$
begin
 if TG_OP='DELETE' then
  insert into public.company_inventory_count_history(company_id,product_id,event_type,previous_quantity,previous_unit,revision,actor_id) values(old.company_id,old.product_id,'deleted',old.quantity,old.stock_unit,old.revision,auth.uid()); return old;
 elsif TG_OP='INSERT' then
  insert into public.company_inventory_count_history(company_id,product_id,event_type,quantity,stock_unit,revision,actor_id) values(new.company_id,new.product_id,'created',new.quantity,new.stock_unit,new.revision,auth.uid()); return new;
 else
  insert into public.company_inventory_count_history(company_id,product_id,event_type,previous_quantity,quantity,previous_unit,stock_unit,revision,actor_id) values(new.company_id,new.product_id,'updated',old.quantity,new.quantity,old.stock_unit,new.stock_unit,new.revision,auth.uid()); return new;
 end if;
end;$fn$;
revoke all on function vetconnect_private.record_inventory_count_history() from public,anon,authenticated;
drop trigger if exists vc_inventory_count_history on public.company_product_inventory;
create trigger vc_inventory_count_history after insert or update or delete on public.company_product_inventory for each row execute function vetconnect_private.record_inventory_count_history();
notify pgrst,'reload schema';
commit;
