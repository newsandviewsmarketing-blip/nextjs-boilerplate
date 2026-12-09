-- Non-clinical business services; independent of licensed veterinary practice.
create table if not exists public.company_service_offers (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete restrict,
 name text not null check(char_length(name) between 1 and 180),
 category_label text not null check(char_length(category_label) between 1 and 120),
 description text not null default '' check(char_length(description)<=6000),
 coverage text not null default '' check(char_length(coverage)<=500),
 status text not null default 'draft' check(status in ('draft','submitted','returned','reviewed','archived')),
 review_note text not null default '' check(char_length(review_note)<=2000),
 created_by uuid not null references public.profiles(id),
 updated_by uuid not null references public.profiles(id),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.company_service_offers enable row level security;
revoke all on public.company_service_offers from public,anon,authenticated;
grant select on public.company_service_offers to authenticated;
create index if not exists company_service_offers_company_idx on public.company_service_offers(company_id,updated_at desc);
drop policy if exists company_service_offers_read on public.company_service_offers;
create policy company_service_offers_read on public.company_service_offers for select to authenticated using(public.can_assign_company_editor(company_id));
create or replace function public.save_company_service_offer(p_company uuid,p_id uuid,p_name text,p_category text,p_description text,p_coverage text,p_submit boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if not public.can_assign_company_editor(p_company) then raise exception 'Service editing not authorized' using errcode='42501'; end if;
 if p_submit and coalesce(trim(p_description),'')='' then raise exception 'Description required'; end if;
 if p_id is null then
 insert into public.company_service_offers(company_id,name,category_label,description,coverage,status,created_by,updated_by)
 values(p_company,trim(p_name),trim(p_category),coalesce(p_description,''),coalesce(p_coverage,''),case when p_submit then 'submitted' else 'draft' end,auth.uid(),auth.uid()) returning id into result_id;
 else
 update public.company_service_offers set name=trim(p_name),category_label=trim(p_category),description=coalesce(p_description,''),coverage=coalesce(p_coverage,''),status=case when p_submit then 'submitted' else 'draft' end,updated_by=auth.uid(),updated_at=now()
 where id=p_id and company_id=p_company and status in ('draft','returned') returning id into result_id;
 if not found then raise exception 'Service not editable' using errcode='42501'; end if;
 end if;
 return result_id;
end; $$;
create or replace function public.review_company_service_offer(p_company uuid,p_id uuid,p_decision text,p_note text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.is_account_active() or not public.has_admin_permission('directories.manage') or not public.has_admin_permission('users.manage') then raise exception 'Review not authorized' using errcode='42501'; end if;
 if p_decision not in ('reviewed','returned','archived') then raise exception 'Invalid decision'; end if;
 update public.company_service_offers set status=p_decision,review_note=coalesce(p_note,''),updated_by=auth.uid(),updated_at=now() where id=p_id and company_id=p_company and (status='submitted' or (p_decision='archived' and status in ('draft','returned','reviewed')));
 if not found then raise exception 'Invalid service review transition'; end if;
end; $$;
revoke all on function public.save_company_service_offer(uuid,uuid,text,text,text,text,boolean),public.review_company_service_offer(uuid,uuid,text,text) from public,anon;
grant execute on function public.save_company_service_offer(uuid,uuid,text,text,text,text,boolean),public.review_company_service_offer(uuid,uuid,text,text) to authenticated;
notify pgrst,'reload schema';
