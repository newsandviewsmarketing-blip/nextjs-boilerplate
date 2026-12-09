-- Explicit editorial assignments: drafts only, not company membership or publication rights.
create table if not exists public.company_editor_assignments (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.companies(id) on delete restrict,
 assignee_id uuid not null references public.profiles(id) on delete restrict,
 assigned_by uuid not null references public.profiles(id) on delete restrict,
 section text not null check (section in ('profile','products','services','guide','categories')),
 title text not null check (char_length(title) between 1 and 180),
 draft jsonb not null default '{}'::jsonb check (jsonb_typeof(draft)='object' and octet_length(draft::text)<=24000),
 status text not null default 'assigned' check (status in ('assigned','draft','submitted','reviewed','returned','revoked')),
 review_note text not null default '' check(char_length(review_note)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
alter table public.company_editor_assignments enable row level security;
revoke all on public.company_editor_assignments from public, anon, authenticated;
grant select on public.company_editor_assignments to authenticated;
create index if not exists company_editor_assignments_assignee_idx on public.company_editor_assignments(assignee_id,status);
create index if not exists company_editor_assignments_company_idx on public.company_editor_assignments(company_id,updated_at desc);
create or replace function public.can_assign_company_editor(p_company uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null and public.is_account_active() and (
   (public.has_admin_permission('users.manage') and public.has_admin_permission('directories.manage'))
   or (public.company_has_permission(p_company,'members.manage') and public.company_has_permission(p_company,'company.manage'))
 );
$$;
revoke all on function public.can_assign_company_editor(uuid) from public,anon;
grant execute on function public.can_assign_company_editor(uuid) to authenticated;
drop policy if exists company_editor_assignments_read on public.company_editor_assignments;
create policy company_editor_assignments_read on public.company_editor_assignments for select to authenticated
using (public.is_account_active() and (assignee_id=auth.uid() or public.can_assign_company_editor(company_id)));
create or replace function public.assign_company_editor_task(p_company uuid,p_assignee uuid,p_section text,p_title text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if not public.can_assign_company_editor(p_company) then raise exception 'Assignment not authorized' using errcode='42501'; end if;
 if not public.is_account_active(p_assignee) then raise exception 'Select an active user'; end if;
 insert into public.company_editor_assignments(company_id,assignee_id,assigned_by,section,title)
 values(p_company,p_assignee,auth.uid(),p_section,trim(p_title)) returning id into result_id;
 return result_id;
end; $$;
create or replace function public.save_company_editor_task(p_id uuid,p_draft jsonb,p_submit boolean)
returns void language plpgsql security definer set search_path='' as $$
declare item record;
begin
 if auth.uid() is null or not public.is_account_active() then raise exception 'Account access required' using errcode='42501'; end if;
 if p_draft is null or jsonb_typeof(p_draft)<>'object' or octet_length(p_draft::text)>24000 then raise exception 'Invalid draft'; end if;
 for item in select key,value from jsonb_each(p_draft) loop
  if item.key not in ('name','category','description','source_reference') or jsonb_typeof(item.value)<>'string' or char_length(item.value#>>'{}')>6000 then raise exception 'Invalid editorial field'; end if;
 end loop;
 if p_submit and (coalesce(trim(p_draft->>'name'),'')='' or coalesce(trim(p_draft->>'description'),'')='') then raise exception 'Name and description required'; end if;
 update public.company_editor_assignments set draft=p_draft,status=case when p_submit then 'submitted' else 'draft' end,updated_at=now()
 where id=p_id and assignee_id=auth.uid() and status in ('assigned','draft','returned');
 if not found then raise exception 'Assignment is not editable' using errcode='42501'; end if;
end; $$;
create or replace function public.review_company_editor_task(p_id uuid,p_decision text,p_note text)
returns void language plpgsql security definer set search_path='' as $$
declare item public.company_editor_assignments%rowtype;
begin
 select * into item from public.company_editor_assignments where id=p_id for update;
 if not found or not public.can_assign_company_editor(item.company_id) then raise exception 'Review not authorized' using errcode='42501'; end if;
 if p_decision not in ('reviewed','returned','revoked') or (p_decision<>'revoked' and item.status<>'submitted') or item.status='revoked' then raise exception 'Invalid task transition'; end if;
 update public.company_editor_assignments set status=p_decision,review_note=coalesce(p_note,''),updated_at=now() where id=p_id;
end; $$;
revoke all on function public.assign_company_editor_task(uuid,uuid,text,text), public.save_company_editor_task(uuid,jsonb,boolean),public.review_company_editor_task(uuid,text,text) from public,anon;
grant execute on function public.assign_company_editor_task(uuid,uuid,text,text),public.save_company_editor_task(uuid,jsonb,boolean),public.review_company_editor_task(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
