begin;

-- This directory exception is separate from account activation, veterinary
-- verification, PVMC evidence and clinical authorization. No existing record
-- is reclassified or published by this migration.
update public.admin_role_permissions
set permissions=array_append(permissions,'profiles.nonclinical_exception'),
    updated_at=now()
where role='super_admin' and not ('profiles.nonclinical_exception'=any(permissions));

create table public.nonclinical_profile_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  state text not null check(state in ('approved','revoked')),
  public_name text not null check(char_length(public_name) between 1 and 140),
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz not null default now()
);
alter table public.nonclinical_profile_exceptions enable row level security;
revoke all on public.nonclinical_profile_exceptions from public,anon,authenticated;

create schema if not exists private;
create function private.can_review_nonclinical_profile_exception()
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null
   and public.is_account_active()
   and public.has_admin_permission('profiles.nonclinical_exception')
   and (
     public.is_super_admin()
     or exists (
       select 1 from public.admin_user_permissions p
       where p.user_id=auth.uid()
         and 'profiles.nonclinical_exception'=any(p.granted_permissions)
         and not ('profiles.nonclinical_exception'=any(p.revoked_permissions))
     )
   )
$$;
revoke all on function private.can_review_nonclinical_profile_exception() from public,anon,authenticated;

-- Permit authorized delegates to view only eligibility and the current decision;
-- the regular User Dossier and its private records keep their existing guards.
create function public.get_nonclinical_profile_exception(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  if not private.can_review_nonclinical_profile_exception() or p_user_id is null or p_user_id=auth.uid() then
    raise exception 'Non-clinical exception access required';
  end if;
  select jsonb_build_object(
    'state',coalesce(e.state,'none'),
    'eligible',coalesce(p.account_status='active' and pp.profile_visibility='public'
      and pp.verification_status='pending' and char_length(btrim(p.full_name)) between 1 and 140,false),
    'decided_at',e.decided_at,
    'display_name',case when p.account_status='active' and pp.profile_visibility='public' then p.full_name end
  )
  into result
  from public.profiles p
  left join public.professional_profiles pp on pp.user_id=p.id
  left join public.nonclinical_profile_exceptions e on e.user_id=p.id
  where p.id=p_user_id and ((p.account_status='active' and pp.profile_visibility='public') or e.id is not null);
  return result;
end
$$;
revoke all on function public.get_nonclinical_profile_exception(uuid) from public,anon,authenticated;
grant execute on function public.get_nonclinical_profile_exception(uuid) to authenticated;

create function public.review_nonclinical_profile_exception(p_user_id uuid,p_decision text,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); target_name text; note text:=btrim(coalesce(p_reason,'')); existing uuid;
begin
  if not private.can_review_nonclinical_profile_exception() or p_user_id is null or p_user_id=actor then
    raise exception 'Non-clinical exception access required; self-review is not allowed';
  end if;
  if p_decision is null or p_decision not in ('approved','revoked') or char_length(note) not between 25 and 1500 then
    raise exception 'Select a decision and add a 25–1500 character review reason';
  end if;
  if p_decision='approved' then
    -- Lock the exact eligible target and its independent professional profile.
    -- No public consent is created or changed here.
    select btrim(regexp_replace(p.full_name,'^((dr[.]?|doctor|vet[.]?)[[:space:]]+)+','','i'))
    into target_name
    from public.profiles p join public.professional_profiles pp on pp.user_id=p.id
    where p.id=p_user_id and p.account_status='active' and pp.profile_visibility='public'
      and pp.verification_status='pending'
    for update of p,pp;
    if not found or target_name is null or char_length(target_name) not between 1 and 140 then
      raise exception 'An active account and an existing pending professional profile with public visibility are required';
    end if;
    insert into public.nonclinical_profile_exceptions(user_id,state,public_name,decided_by)
      values(p_user_id,'approved',target_name,actor)
    on conflict(user_id) do update
      set state='approved',public_name=excluded.public_name,decided_by=actor,decided_at=now()
    returning id into existing;
  else
    update public.nonclinical_profile_exceptions
      set state='revoked',decided_by=actor,decided_at=now()
    where user_id=p_user_id and state='approved'
    returning id into existing;
    if not found then raise exception 'No active exception to revoke'; end if;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(actor,'profile.nonclinical_exception.'||p_decision,'professional',p_user_id,
      jsonb_build_object('exception_id',existing,'reason',note,'scope','nonclinical_professional_directory'));
  return p_decision;
end
$$;
revoke all on function public.review_nonclinical_profile_exception(uuid,text,text) from public,anon,authenticated;
grant execute on function public.review_nonclinical_profile_exception(uuid,text,text) to authenticated;

-- Keep the ordinary verified professional listing unchanged. The exception
-- branch deliberately omits the account ID so public detail loaders do not
-- hydrate linked education, practice, credentials, experience or contacts.
create or replace view public.public_professionals with (security_barrier=true) as
select pp.user_id,pp.slug,p.full_name,pp.professional_type,pp.headline,pp.current_position,pp.organization_name,coalesce(pp.city,p.city) as city,pp.province,pp.years_experience,pp.skills,true as profile_verified,pp.image_url,
       pp.public_summary,pp.district,pp.tehsil,
       null::text as public_phone,null::text as contact_email,null::text as address,null::text as google_maps_url
from public.professional_profiles pp join public.profiles p on p.id=pp.user_id
where p.account_status='active' and pp.verification_status='approved' and pp.profile_visibility='public'
union all
select null::uuid,'nonclinical-'||e.id::text,e.public_name,'Non-clinical professional'::text,
       'VetConnect-verified non-clinical profile only'::text,
       null::text,null::text,coalesce(pp.city,p.city),pp.province,0,'{}'::text[],true,null::text,
       'This listing is a VetConnect non-clinical profile check only. It does not verify PVMC registration or authorize treatment, veterinary bookings, or clinical services.'::text,
       null::text,null::text,null::text,null::text,null::text,null::text
from public.nonclinical_profile_exceptions e
join public.profiles p on p.id=e.user_id
join public.professional_profiles pp on pp.user_id=e.user_id
where e.state='approved' and p.account_status='active' and pp.profile_visibility='public'
  and pp.verification_status='pending'
  and e.public_name=btrim(regexp_replace(p.full_name,'^((dr[.]?|doctor|vet[.]?)[[:space:]]+)+','','i'));

commit;
