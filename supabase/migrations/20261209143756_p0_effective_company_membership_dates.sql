begin;
-- Enforce the same effective membership dates used by editor assignee selection.
create or replace function public.company_has_permission(p_company_id uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $function$
 select public.is_account_active(auth.uid()) and exists (
  select 1 from public.company_members cm
  join public.companies c on c.id=cm.company_id
  where cm.company_id=p_company_id and cm.user_id=auth.uid()
    and cm.is_current is true and cm.membership_status='active'
    and cm.verification_status='approved'::public.approval_status
    and (cm.start_date is null or cm.start_date<=current_date)
    and (cm.end_date is null or cm.end_date>=current_date)
    and c.record_status='active'
    and (cm.member_role='owner' or 'company.manage'=any(coalesce(cm.permissions,'{}'::text[]))
         or p_permission=any(coalesce(cm.permissions,'{}'::text[])))
 );
$function$;
create or replace function public.get_my_company_workspaces()
returns table(company_id uuid,legacy_company_user_id uuid,canonical_name text,company_verification_status text,member_role text,designation text,permissions text[])
language sql stable security definer set search_path='' as $function$
 select c.id,c.legacy_company_user_id,c.canonical_name,c.verification_status::text,cm.member_role,cm.designation,cm.permissions
 from public.company_members cm join public.companies c on c.id=cm.company_id
 where cm.user_id=auth.uid() and public.is_account_active(auth.uid()) and cm.membership_status='active'
 and cm.verification_status='approved'::public.approval_status and cm.is_current=true and c.record_status='active'
 and (cm.start_date is null or cm.start_date<=current_date)
 and (cm.end_date is null or cm.end_date>=current_date)
 order by cm.is_primary desc,c.canonical_name;
$function$;
revoke all on function public.get_my_company_workspaces() from public,anon;
grant execute on function public.get_my_company_workspaces() to authenticated;
notify pgrst,'reload schema';
commit;
