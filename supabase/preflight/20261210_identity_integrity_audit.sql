-- Read-only aggregate audit; never includes personal record values.
select 'auth_accounts' metric,count(*)::bigint n from auth.users
union all select 'auth_without_profile',count(*) from auth.users u left join public.profiles p on p.id=u.id where p.id is null
union all select 'profile_without_auth',count(*) from public.profiles p left join auth.users u on p.id=u.id where u.id is null
union all select 'primary_role_without_grant',count(*) from public.profiles p where not exists(select 1 from public.user_roles r where r.user_id=p.id and r.role=p.primary_role)
union all select 'duplicate_normalized_profile_email_groups',count(*) from (select lower(btrim(email)) from public.profiles where nullif(btrim(email),'') is not null group by lower(btrim(email)) having count(*)>1) a
union all select 'companies',count(*) from public.companies
union all select 'company_members_without_profile',count(*) from public.company_members m left join public.profiles p on p.id=m.user_id where p.id is null
union all select 'products_without_company',count(*) from public.products p left join public.companies c on c.id=p.company_id where c.id is null
union all select 'inquiry_company_mismatch',count(*) from public.product_inquiries i left join public.products p on p.id=i.product_id where p.id is null or i.company_id is distinct from p.company_id
union all select 'clinic_owner_missing',count(*) from public.clinics c left join public.profiles p on p.id=c.owner_id where c.owner_id is not null and p.id is null
union all select 'lab_owner_missing',count(*) from public.laboratories l left join public.profiles p on p.id=l.owner_id where l.owner_id is not null and p.id is null
union all select 'vets_without_professional_profile',count(*) from public.veterinarian_profiles v left join public.professional_profiles p on p.user_id=v.user_id where p.user_id is null
union all select 'unverified_auth',count(*) from auth.users where email_confirmed_at is null
union all select 'registration_drafts',count(*) from public.registration_completion_gate where review_status='pending' and (completed_at is null or submitted_at is null)
union all select 'submitted_pending',count(*) from public.registration_completion_gate where review_status='pending' and completed_at is not null and submitted_at is not null;

select 'master_items' metric,count(*) n from public.master_data_items
union all select 'duplicate_active_reference_label_groups',count(*) from (select category,parent_id,lower(btrim(label)) from public.master_data_items where is_active group by category,parent_id,lower(btrim(label)) having count(*)>1) d
union all select 'missing_master_parent',count(*) from public.master_data_items m left join public.master_data_items p on p.id=m.parent_id where m.parent_id is not null and p.id is null;

-- This is a narrow anonymous-access check, not an exhaustive RLS security audit.
begin read only;
set local role anon;
select 'profiles' metric,count(*) n from public.profiles
union all select 'user_roles',count(*) from public.user_roles
union all select 'registration_evidence',count(*) from public.registration_evidence
union all select 'registration_completion_gate',count(*) from public.registration_completion_gate
union all select 'registration_profile_details',count(*) from public.registration_profile_details
union all select 'company_members',count(*) from public.company_members
union all select 'laboratory_information_requests',count(*) from public.laboratory_information_requests
union all select 'audit_logs',count(*) from public.audit_logs;
rollback;
