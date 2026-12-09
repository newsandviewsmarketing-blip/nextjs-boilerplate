begin;
alter table public.company_private_contacts
  add column if not exists is_active boolean not null default true,
  add column if not exists is_public boolean not null default false,
  add column if not exists public_email boolean not null default false,
  add column if not exists public_office_phone boolean not null default false,
  add column if not exists public_mobile_phone boolean not null default false;
alter table public.company_profile_content
  add column if not exists brand_primary text check (brand_primary ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists brand_secondary text check (brand_secondary ~ '^#[0-9A-Fa-f]{6}$'),
  add column if not exists brand_font text check (brand_font in ('system','serif'));
-- Deliberate allowlisted publication projection. Never expose private notes or reporting details.
create or replace view public.public_company_leadership with (security_barrier=true) as
select m.id,m.company_id,m.sort_order,m.full_name,m.designation,m.department,
case when m.public_email then m.email end as email,
case when m.public_office_phone then m.office_phone end as office_phone,
case when m.public_mobile_phone then m.mobile_phone end as mobile_phone
from public.company_private_contacts m join public.companies c on c.id=m.company_id
where m.is_active and m.is_public and c.is_published and c.verification_status='approved' and c.record_status='active';
revoke all on public.public_company_leadership from public,anon,authenticated;
grant select on public.public_company_leadership to anon,authenticated;
-- Append-only internal audit metadata; no personal contact values copied.
create table if not exists vetconnect_private.company_management_audit (
 id bigint generated always as identity primary key, company_id uuid not null,
 member_id uuid, actor_id uuid, operation text not null, occurred_at timestamptz not null default now());
alter table vetconnect_private.company_management_audit enable row level security;
revoke all on vetconnect_private.company_management_audit from public,anon,authenticated;
create or replace function vetconnect_private.audit_company_management() returns trigger language plpgsql security definer set search_path='' as $audit$
begin
 if TG_OP='DELETE' then
 insert into vetconnect_private.company_management_audit(company_id,member_id,actor_id,operation) values(old.company_id,old.id,auth.uid(),TG_OP); return old;
 end if;
 insert into vetconnect_private.company_management_audit(company_id,member_id,actor_id,operation) values(new.company_id,new.id,auth.uid(),TG_OP); return new;
end;$audit$;
revoke all on function vetconnect_private.audit_company_management() from public,anon,authenticated;
drop trigger if exists company_management_audit_trigger on public.company_private_contacts;
create trigger company_management_audit_trigger after insert or update or delete on public.company_private_contacts for each row execute function vetconnect_private.audit_company_management();
create or replace function public.save_company_profile_supplement(
  p_company_id uuid, p_public jsonb, p_contacts jsonb, p_core jsonb default null
) returns void
language plpgsql security invoker set search_path = 'public'
as $body$
declare v_contact jsonb; v_pos integer := 0; v_legacy uuid; v_changed integer; v_id uuid; v_seen uuid[] := '{}';
begin
  if auth.uid() is null or not
      (public.is_admin() or public.company_has_permission(p_company_id,'company.manage')) then
    raise exception 'Company editing is not authorized.' using errcode='42501';
  end if;
  if p_public is null or jsonb_typeof(p_public) <> 'object' then
    raise exception 'Invalid company profile content.';
  end if;
  if p_contacts is null or jsonb_typeof(p_contacts) <> 'array' then
    raise exception 'Invalid management contacts.';
  end if;
  if length(coalesce(p_public->>'tagline','')) > 240 then
    raise exception 'Company introduction is too long.';
  end if;

  -- Owner and administrator edits update canonical + legacy company records in
  -- the same transaction as presentation and management contacts.
  if p_core is not null then
    if jsonb_typeof(p_core) <> 'object'
      or length(trim(coalesce(p_core->>'canonical_name',''))) not between 1 and 180
      or length(coalesce(p_core->>'description','')) > 6000 then
      raise exception 'Invalid company identity or description.';
    end if;
    update public.companies set
      canonical_name=trim(p_core->>'canonical_name'),
      legal_name=nullif(trim(p_core->>'legal_name'),''),
      trade_name=nullif(trim(p_core->>'trade_name'),''),
      business_type=nullif(trim(p_core->>'business_type'),''),
      registration_number=nullif(trim(p_core->>'registration_number'),''),
      province=nullif(trim(p_core->>'province'),''),
      district=nullif(trim(p_core->>'district'),''),
      tehsil=nullif(trim(p_core->>'tehsil'),''),
      city=nullif(trim(p_core->>'city'),''),
      address=nullif(trim(p_core->>'address'),''),
      public_phone=nullif(trim(p_core->>'public_phone'),''),
      public_email=nullif(trim(p_core->>'public_email'),''),
      website=nullif(trim(p_core->>'website'),''),
      google_maps_url=nullif(trim(p_core->>'google_maps_url'),''),
      logo_url=nullif(trim(p_core->>'logo_url'),''),
      cover_image_url=nullif(trim(p_core->>'cover_image_url'),''),
      description=nullif(trim(p_core->>'description'),''),
      updated_at=now()
    where id=p_company_id;
    if not found then raise exception 'Company not found or edit denied.' using errcode='42501'; end if;
    select c.legacy_company_user_id into v_legacy
    from public.companies c where c.id=p_company_id;
    if v_legacy is not null then
      update public.company_profiles set
        company_name=trim(p_core->>'canonical_name'),
        legal_name=nullif(trim(p_core->>'legal_name'),''),
        trade_name=nullif(trim(p_core->>'trade_name'),''),
        business_type=nullif(trim(p_core->>'business_type'),''),
        registration_number=nullif(trim(p_core->>'registration_number'),''),
        province=nullif(trim(p_core->>'province'),''),
        district=nullif(trim(p_core->>'district'),''),
        tehsil=nullif(trim(p_core->>'tehsil'),''),
        city=nullif(trim(p_core->>'city'),''),
        address=nullif(trim(p_core->>'address'),''),
        contact_email=nullif(trim(p_core->>'public_email'),''),
        website=nullif(trim(p_core->>'website'),''),
        logo_url=nullif(trim(p_core->>'logo_url'),''),
        cover_image_url=nullif(trim(p_core->>'cover_image_url'),''),
        description=nullif(trim(p_core->>'description'),''),
        short_description=nullif(trim(p_public->>'tagline'),''),
        year_established=nullif(p_public->>'year_established','')::integer,
        updated_at=now()
      where user_id=v_legacy;
      get diagnostics v_changed = row_count;
      if v_changed <> 1 then
        raise exception 'Legacy company profile could not be synchronized.' using errcode='42501';
      end if;
    end if;
  end if;

  insert into public.company_profile_content
    (company_id,year_established,tagline,facebook_url,instagram_url,linkedin_url,youtube_url,other_url,profile_tone,updated_at)
  values (
    p_company_id,nullif(p_public->>'year_established','')::integer,
    nullif(trim(p_public->>'tagline'),''),
    nullif(trim(p_public->>'facebook_url'),''),
    nullif(trim(p_public->>'instagram_url'),''),
    nullif(trim(p_public->>'linkedin_url'),''),
    nullif(trim(p_public->>'youtube_url'),''),
    nullif(trim(p_public->>'other_url'),''),
    case when p_public->>'profile_tone' in ('navy','orange','slate')
      then p_public->>'profile_tone' else 'navy' end,now()
  )
  on conflict (company_id) do update set
    year_established=excluded.year_established,tagline=excluded.tagline,
    facebook_url=excluded.facebook_url,instagram_url=excluded.instagram_url,
    linkedin_url=excluded.linkedin_url,youtube_url=excluded.youtube_url,
    other_url=excluded.other_url,profile_tone=excluded.profile_tone,updated_at=now();

  -- Serialize edits for this company; existing IDs are never deleted by a profile save.
  perform 1 from public.companies where id=p_company_id for update;
  update public.company_profile_content set brand_primary=case when p_public?'brand_primary' then nullif(p_public->>'brand_primary','') else brand_primary end, brand_secondary=case when p_public?'brand_secondary' then nullif(p_public->>'brand_secondary','') else brand_secondary end, brand_font=coalesce(p_public->>'brand_font',brand_font) where company_id=p_company_id;
  for v_contact in select value from jsonb_array_elements(p_contacts) loop
    if jsonb_typeof(v_contact) <> 'object' or length(trim(coalesce(v_contact->>'full_name',''))) > 150 then
      raise exception 'Invalid management contact.';
    end if;
    if trim(coalesce(v_contact->>'full_name','')) <> '' then
      v_id := nullif(v_contact->>'id','')::uuid;
      if v_id is null then
        -- Compatibility for an old client: only reuse a uniquely matching existing record.
        select case when count(*)=1 then (array_agg(id))[1] end into v_id from public.company_private_contacts where company_id=p_company_id and full_name=trim(v_contact->>'full_name') and coalesce(designation,'')=coalesce(v_contact->>'designation','');
        v_id := coalesce(v_id,gen_random_uuid());
      end if;
      if v_id=any(v_seen) then raise exception 'Duplicate management ID'; end if;
      v_seen:=array_append(v_seen,v_id);
      insert into public.company_private_contacts
        (id,company_id,sort_order,full_name,designation,department,office_phone,mobile_phone,email,reports_to,notes,is_active,is_public,public_email,public_office_phone,public_mobile_phone)
      values(v_id,p_company_id,v_pos,trim(v_contact->>'full_name'),left(nullif(trim(v_contact->>'designation'),''),150),left(nullif(trim(v_contact->>'department'),''),120),left(nullif(trim(v_contact->>'office_phone'),''),60),left(nullif(trim(v_contact->>'mobile_phone'),''),60),left(nullif(trim(v_contact->>'email'),''),240),left(nullif(trim(v_contact->>'reports_to'),''),150),left(nullif(trim(v_contact->>'notes'),''),1500),coalesce((v_contact->>'is_active')::boolean,true),coalesce((v_contact->>'is_public')::boolean,false),coalesce((v_contact->>'public_email')::boolean,false),coalesce((v_contact->>'public_office_phone')::boolean,false),coalesce((v_contact->>'public_mobile_phone')::boolean,false))
      on conflict(id) do update set sort_order=excluded.sort_order,full_name=excluded.full_name,designation=excluded.designation,department=excluded.department,office_phone=excluded.office_phone,mobile_phone=excluded.mobile_phone,email=excluded.email,reports_to=excluded.reports_to,notes=excluded.notes,is_active=case when v_contact?'is_active' then excluded.is_active else company_private_contacts.is_active end,is_public=case when v_contact?'is_public' then excluded.is_public else company_private_contacts.is_public end,public_email=case when v_contact?'public_email' then excluded.public_email else company_private_contacts.public_email end,public_office_phone=case when v_contact?'public_office_phone' then excluded.public_office_phone else company_private_contacts.public_office_phone end,public_mobile_phone=case when v_contact?'public_mobile_phone' then excluded.public_mobile_phone else company_private_contacts.public_mobile_phone end
      where company_private_contacts.company_id=p_company_id;
      if not found then raise exception 'Management record belongs to another company' using errcode='42501'; end if;
    end if;
    v_pos := v_pos+1;
  end loop;
end;
$body$;
revoke all on function public.save_company_profile_supplement(uuid,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.save_company_profile_supplement(uuid,jsonb,jsonb,jsonb) to authenticated;

-- Immutable identity and soft deactivation for normal API users.
create or replace function vetconnect_private.protect_management_identity() returns trigger language plpgsql set search_path='' as $guard$
begin
 if new.id is distinct from old.id or new.company_id is distinct from old.company_id then
 raise exception 'Management identity cannot be changed' using errcode='42501';
 end if;
 return new;
end;$guard$;
drop trigger if exists company_management_identity_guard on public.company_private_contacts;
create trigger company_management_identity_guard before update on public.company_private_contacts for each row execute function vetconnect_private.protect_management_identity();
revoke delete on public.company_private_contacts from authenticated;
commit;
