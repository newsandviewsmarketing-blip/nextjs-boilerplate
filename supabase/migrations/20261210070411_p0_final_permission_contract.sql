begin;
-- Final permission contract: supersedes earlier membership migrations in chronological replay.
create or replace function public.company_has_permission(p_company_id uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $function$
 select public.is_account_active(auth.uid()) and exists (
  select 1 from public.company_members cm join public.companies c on c.id=cm.company_id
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
create or replace function public.has_admin_permission(check_permission text, check_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path='' as $function$
 with role_access as (
   select coalesce(bool_or(check_permission=any(arp.permissions)),false) as allowed
   from public.user_roles ur join public.admin_role_permissions arp on arp.role=ur.role
   where ur.user_id=check_user_id
 ), individual as (
   select coalesce(check_permission=any(granted_permissions),false) as granted,
          coalesce(check_permission=any(revoked_permissions),false) as revoked
   from public.admin_user_permissions where user_id=check_user_id
 )
 select case
   when not public.is_account_active(check_user_id) then false
   when coalesce((select revoked from individual),false) then false
   when coalesce((select granted from individual),false) then true
   else coalesce((select allowed from role_access),false)
 end;
$function$;
notify pgrst,'reload schema';
commit;
