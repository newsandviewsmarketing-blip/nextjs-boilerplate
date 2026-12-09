begin;
-- VC-021-SEC-001: existing permission contract, current membership and active company required.
create or replace function public.company_has_permission(p_company_id uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $function$
 select public.is_account_active(auth.uid()) and exists (
  select 1 from public.company_members cm
  join public.companies c on c.id=cm.company_id
  where cm.company_id=p_company_id and cm.user_id=auth.uid()
    and cm.is_current is true and cm.membership_status='active'
    and cm.verification_status='approved'::public.approval_status
    and c.record_status='active'
    and (cm.member_role='owner' or 'company.manage'=any(coalesce(cm.permissions,'{}'::text[]))
         or p_permission=any(coalesce(cm.permissions,'{}'::text[])))
 );
$function$;
commit;
