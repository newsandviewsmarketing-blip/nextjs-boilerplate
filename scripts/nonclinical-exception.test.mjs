import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";

const uid = (suffix) => `00000000-0000-4000-8000-${String(suffix).padStart(12,"0")}`;
const [superAdmin, reviewer, delegate, target, privateTarget, ordinary] = [1,2,3,4,5,6].map(uid);
const permission = "profiles.nonclinical_exception";
const note = "Identity paperwork checked for a nonclinical directory entry only.";

test("a delegated nonclinical exception does not grant clinical rights or expose private profile data", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
      $$;
      grant usage on schema auth to anon,authenticated;
      create table public.profiles(id uuid primary key, full_name text, account_status text, city text);
      create table public.professional_profiles(user_id uuid primary key references public.profiles,
        slug text,professional_type text,headline text,current_position text,organization_name text,city text,
        province text,years_experience integer,skills text[],image_url text,public_summary text,district text,
        tehsil text,profile_visibility text,verification_status text);
      create table public.veterinarian_profiles(user_id uuid primary key references public.profiles,
        pvmc_number text,verification_status text,pvmc_verification_status text);
      create table public.user_roles(user_id uuid,role text);
      create table public.admin_role_permissions(role text primary key,permissions text[] not null,updated_at timestamptz default now());
      create table public.admin_user_permissions(user_id uuid primary key,granted_permissions text[] not null,revoked_permissions text[] not null);
      create table public.audit_logs(actor_id uuid,action text,entity_type text,entity_id uuid,metadata jsonb);
      create function public.is_account_active() returns boolean language sql stable as $$
        select exists(select 1 from public.profiles where id=auth.uid() and account_status='active')
      $$;
      create function public.is_super_admin() returns boolean language sql stable as $$
        select public.is_account_active() and exists(select 1 from public.user_roles where user_id=auth.uid() and role='super_admin')
      $$;
      create function public.has_admin_permission(p_permission text) returns boolean language sql stable as $$
        select not exists(select 1 from public.admin_user_permissions where user_id=auth.uid() and p_permission=any(revoked_permissions))
          and (exists(select 1 from public.admin_user_permissions where user_id=auth.uid() and p_permission=any(granted_permissions))
              or exists(select 1 from public.admin_role_permissions arp join public.user_roles ur using(role)
                            where ur.user_id=auth.uid() and p_permission=any(arp.permissions)))
      $$;
      create view public.public_professionals with (security_barrier=true) as
        select pp.user_id,pp.slug,p.full_name,pp.professional_type,pp.headline,pp.current_position,pp.organization_name,
          coalesce(pp.city,p.city) as city,pp.province,pp.years_experience,pp.skills,true as profile_verified,
          pp.image_url,pp.public_summary,pp.district,pp.tehsil,
          null::text as public_phone,null::text as contact_email,null::text as address,null::text as google_maps_url
        from public.professional_profiles pp join public.profiles p on p.id=pp.user_id
        where p.account_status='active' and pp.verification_status='approved' and pp.profile_visibility='public';
      grant select on public.public_professionals to anon,authenticated;
      insert into public.admin_role_permissions(role,permissions)
        values ('super_admin',array['users.manage']),('verification_officer',array['profiles.review','regulatory.review']);
      insert into public.user_roles values ('${superAdmin}','super_admin'),('${reviewer}','verification_officer');
      insert into public.profiles values
        ('${superAdmin}','Administrator','active','Test City'),('${reviewer}','Officer','active','Test City'),
        ('${delegate}','Delegate','active','Test City'),('${target}','Dr. Public Name','active','Test City'),
        ('${privateTarget}','Private Name','active','Test City'),('${ordinary}','Ordinary Name','active','Test City');
      insert into public.professional_profiles(user_id,slug,professional_type,headline,
        organization_name,skills,public_summary,profile_visibility,verification_status) values
        ('${target}','clinical-claims-slug','Veterinarian','Clinical treatment claims','Private organization',
          array['Surgery'],'Original unverified clinical claims','public','pending'),
        ('${privateTarget}','private-ordinary','Animal Health Professional','Private content',null,'{}',null,'owner_only','pending'),
        ('${ordinary}','ordinary-public','Animal Health Professional','Ordinary profile',null,'{}',null,'public','approved');
      insert into public.veterinarian_profiles values ('${target}',null,'pending','pending');
    `);
    await db.exec(await readFile(new URL("../supabase/migrations/20261203184600_nonclinical_profile_exception.sql",import.meta.url),"utf8"));
    const authenticate = async (id) => {
      await db.exec("reset role; set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    };
    const inspect = (id=target) => db.query("select public.get_nonclinical_profile_exception($1) as result",[id]);
    const decide = (decision,id=target) => db.query("select public.review_nonclinical_profile_exception($1,$2,$3) as decision",[id,decision,note]);

    await db.exec("set role anon");
    await assert.rejects(inspect(),/permission denied/);
    await assert.rejects(decide("approved"),/permission denied/);
    await authenticate(reviewer);
    await assert.rejects(decide("approved"),/exception access required/);
    await authenticate(superAdmin);
    await assert.rejects(decide("approved",superAdmin),/self-review/);
    await assert.rejects(decide("approved",privateTarget),/public visibility/);
    assert.equal((await inspect(privateTarget)).rows[0].result,null,"a narrow reviewer receives no private-name record");

    await db.exec("reset role");
    await db.query("insert into public.admin_user_permissions values ($1,array[$2]::text[],'{}')",[delegate,permission]);
    await authenticate(delegate);
    assert.equal((await inspect()).rows[0].result.eligible,true);
    assert.equal((await decide("approved")).rows[0].decision,"approved");
    const status=(await inspect()).rows[0].result;
    assert.equal(status.state,"approved");
    assert.equal(Object.hasOwn(status,"reason"),false);

    await db.exec("reset role; set role anon");
    await assert.rejects(db.query("select * from public.nonclinical_profile_exceptions"),/permission denied/);
    const publicRows=(await db.query("select * from public.public_professionals order by full_name")).rows;
    const limited=publicRows.find(row=>row.professional_type==="Non-clinical professional");
    assert.match(limited.slug,/^nonclinical-[0-9a-f-]+$/);
    assert.equal(limited.full_name,"Public Name");
    assert.equal(limited.user_id,null,"prevents public detail from hydrating linked credentials");
    assert.equal(limited.headline,"VetConnect-verified non-clinical profile only");
    assert.equal(limited.organization_name,null);
    assert.deepEqual(limited.skills,[]);
    assert.equal(limited.contact_email,null);
    assert.equal(JSON.stringify(limited).includes("Original unverified clinical claims"),false);
    assert.equal(JSON.stringify(limited).includes(note),false);
    assert.equal(publicRows.some(row=>row.slug==="ordinary-public"),true);

    await db.exec("reset role");
    assert.deepEqual((await db.query("select pvmc_number,verification_status,pvmc_verification_status from public.veterinarian_profiles where user_id=$1",[target])).rows,
      [{pvmc_number:null,verification_status:"pending",pvmc_verification_status:"pending"}]);
    await db.query("update public.professional_profiles set profile_visibility='owner_only' where user_id=$1",[target]);
    assert.equal((await db.query("select slug from public.public_professionals")).rows.some(row=>row.slug===limited.slug),false,"withdrawn consent hides the exception immediately");
    await db.query("update public.admin_user_permissions set revoked_permissions=array[$2]::text[] where user_id=$1",[delegate,permission]);
    await authenticate(delegate);
    await assert.rejects(decide("revoked"),/exception access required/);
    await authenticate(superAdmin);
    assert.equal((await decide("revoked")).rows[0].decision,"revoked");
    await db.exec("reset role");
    await db.query("update public.professional_profiles set profile_visibility='public' where user_id=$1",[target]);
    assert.equal((await db.query("select slug from public.public_professionals")).rows.some(row=>row.slug===limited.slug),false,"revocation survives later restored public consent");
    const audit=(await db.query("select actor_id,action,metadata from public.audit_logs order by action")).rows;
    assert.deepEqual(audit.map(row=>[row.actor_id,row.action]),[[delegate,"profile.nonclinical_exception.approved"],[superAdmin,"profile.nonclinical_exception.revoked"]]);
    assert.ok(audit.every(row=>row.metadata.scope==="nonclinical_professional_directory"&&row.metadata.reason===note));
  } finally {
    await db.close();
  }
});
