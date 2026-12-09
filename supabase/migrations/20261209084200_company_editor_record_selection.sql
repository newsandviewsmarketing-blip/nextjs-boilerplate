-- Scoped record and assignee selection; all assignments remain editorial drafts.
alter table public.company_editor_assignments
 add column if not exists target_product_id uuid references public.products(id) on delete restrict,
 add column if not exists target_service_id uuid references public.company_service_offers(id) on delete restrict;
alter table public.company_editor_assignments add constraint editor_assignment_target_section
 check ((target_product_id is null or section='products') and (target_service_id is null or section='services'));
create or replace function public.can_select_company_editor_user(p_company uuid,p_user uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(public.can_assign_company_editor(p_company),false) and coalesce(public.is_account_active(p_user),false) and (
 (public.has_admin_permission('users.manage') and public.has_admin_permission('directories.manage'))
 or exists(select 1 from public.company_members m where m.company_id=p_company and m.user_id=p_user and m.membership_status='active' and m.verification_status='approved' and m.is_current and (m.start_date is null or m.start_date<=current_date) and (m.end_date is null or m.end_date>=current_date))
 );
$$;
create or replace function public.search_company_editor_users(p_company uuid,p_search text)
returns table(user_id uuid,display_name text) language plpgsql stable security definer set search_path='' as $$
begin
 if not coalesce(public.can_assign_company_editor(p_company),false) then raise exception 'Search not authorized' using errcode='42501'; end if;
 if char_length(trim(coalesce(p_search,''))) not between 3 and 100 then return; end if;
 return query select p.id,coalesce(nullif(trim(p.full_name),''),'Unnamed user') from public.profiles p
 where strpos(lower(coalesce(p.full_name,'')),lower(trim(p_search)))>0
 and public.can_select_company_editor_user(p_company,p.id)
 order by p.full_name,p.id limit 20;
end; $$;
create or replace function public.assign_company_editor_task(p_company uuid,p_assignee uuid,p_section text,p_title text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if not coalesce(public.can_select_company_editor_user(p_company,p_assignee),false) then raise exception 'Assignment not authorized' using errcode='42501'; end if;
 insert into public.company_editor_assignments(company_id,assignee_id,assigned_by,section,title)
 values(p_company,p_assignee,auth.uid(),p_section,trim(p_title)) returning id into result_id;
 return result_id;
end; $$;
create or replace function public.assign_company_editor_record(p_company uuid,p_assignee uuid,p_section text,p_title text,p_target uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if not coalesce(public.can_select_company_editor_user(p_company,p_assignee),false) then raise exception 'Assignment not authorized' using errcode='42501'; end if;
 if p_target is not null then
  if p_section='products' then
   if not exists(select 1 from public.products p join public.companies c on c.id=p_company where p.id=p_target and (p.company_id=c.id or (p.company_id is null and p.company_user_id=c.legacy_company_user_id))) then raise exception 'Product is outside company scope' using errcode='42501'; end if;
  elsif p_section='services' then
   if not exists(select 1 from public.company_service_offers s where s.id=p_target and s.company_id=p_company) then raise exception 'Service is outside company scope' using errcode='42501'; end if;
  else raise exception 'Target not supported for this section';
  end if;
 end if;
 insert into public.company_editor_assignments(company_id,assignee_id,assigned_by,section,title,target_product_id,target_service_id)
 values(p_company,p_assignee,auth.uid(),p_section,trim(p_title),case when p_section='products' then p_target end,case when p_section='services' then p_target end) returning id into result_id;
 return result_id;
end; $$;
revoke all on function public.can_select_company_editor_user(uuid,uuid),public.search_company_editor_users(uuid,text),public.assign_company_editor_record(uuid,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.search_company_editor_users(uuid,text),public.assign_company_editor_record(uuid,uuid,text,text,uuid) to authenticated;
notify pgrst,'reload schema';
