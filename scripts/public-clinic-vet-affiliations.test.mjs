import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const file = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = file("supabase/migrations/20261203183300_public_clinic_vet_affiliations.sql");

test("public clinic/veterinarian links require consent, both public endpoints and PVMC evidence", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create table public.clinics (
        id uuid primary key, slug text, clinic_name text, city text,
        is_published boolean, archived_at timestamptz, verification_status text, private_phone text
      );
      create table public.veterinarian_profiles (
        user_id uuid primary key, full_name text, pvmc_number text,
        profile_verified boolean, pvmc_verified boolean, opted_in boolean
      );
      create table public.clinic_members (
        clinic_id uuid, professional_user_id uuid, membership_status text,
        is_public boolean, is_primary boolean, private_history text
      );
      create view public.public_clinics as
        select id, slug, clinic_name, city, true as profile_verified from public.clinics
        where is_published and verification_status = 'approved';
      create view public.public_veterinarians as
        select user_id, full_name, profile_verified, pvmc_verified from public.veterinarian_profiles
        where opted_in;

      insert into public.clinics
      select ('00000000-0000-0000-0000-' || lpad(i::text,12,'0'))::uuid,
        'clinic-' || i, 'Clinic ' || i, 'Faisalabad', i <> 3,
        case when i = 4 then now() end, case when i = 2 then 'pending' else 'approved' end, 'not public'
      from generate_series(1,4) i;
      insert into public.veterinarian_profiles
      select ('00000000-0000-0000-0001-' || lpad(i::text,12,'0'))::uuid,
        'Veterinarian ' || i, case when i = 5 then '   ' else 'synthetic' end, i <> 6, i <> 7, i <> 4
      from generate_series(1,7) i;
      insert into public.clinic_members
      select ('00000000-0000-0000-0000-' || lpad(c::text,12,'0'))::uuid,
        ('00000000-0000-0000-0001-' || lpad(v::text,12,'0'))::uuid, membership, visible, c=1 and v=1, 'private'
      from (values (1,1,'active',true), (1,2,'active',false), (1,3,'pending',true),
        (1,4,'active',true), (1,5,'active',true), (1,6,'active',true), (1,7,'active',true),
        (2,1,'active',true), (3,1,'active',true), (4,1,'active',true)) t(c,v,membership,visible);
    `);
    await db.exec(migration);
    await db.exec("set role anon");
    const { rows } = await db.query("select * from public.public_clinic_veterinarian_affiliations");
    assert.deepEqual(rows, [{
      clinic_id:"00000000-0000-0000-0000-000000000001",
      clinic_slug:"clinic-1", clinic_name:"Clinic 1", clinic_city:"Faisalabad",
      veterinarian_user_id:"00000000-0000-0000-0001-000000000001",
      veterinarian_name:"Veterinarian 1", is_primary:true,
    }]);
    await db.exec("reset role");
    await db.exec("update public.clinic_members set membership_status = 'ended' where clinic_id = '00000000-0000-0000-0000-000000000001' and professional_user_id = '00000000-0000-0000-0001-000000000001'");
    await db.exec("set role authenticated");
    assert.equal((await db.query("select * from public.public_clinic_veterinarian_affiliations")).rows.length,0);
  } finally {
    await db.close();
  }
});

test("both public detail pages use the narrow view without changing published clinic service cities", () => {
  const vet = file("app/vets/[id]/page.tsx");
  const clinic = file("app/clinics/[slug]/page.tsx");
  assert.match(vet, /\.from\("public_clinic_veterinarian_affiliations"\)/);
  assert.match(vet, /\/clinics\/\$\{encodeURIComponent\(clinic\.clinic_slug\)\}/);
  assert.match(clinic, /\.from\("public_clinic_veterinarian_affiliations"\)/);
  assert.match(clinic, /\/vets\/\$\{encodeURIComponent\(member\.vet_id\)\}/);
  assert.doesNotMatch(migration, /other_cities|public_phone|contact_email|private_history/);
});
