import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {PGlite} from "@electric-sql/pglite";
const migration=readFileSync(new URL("../supabase/migrations/20261204043000_public_clinics_safe_projection.sql",import.meta.url),"utf8");
test("public view works for anon without changing base-table permissions, and serves only approved published active clinics",async()=>{
 const db=new PGlite();
 try{
  await db.exec(`
    create role anon;
    create role authenticated;
    create table public.profiles(id integer primary key,account_status text,private_contact text);
    create table public.clinics(id integer primary key,owner_id integer,slug text,clinic_name text,facility_type text,
     description text,city text,province text,address text,public_phone text,public_email text,website text,working_hours text,
     emergency_service boolean,services text[],species text[],district text,tehsil text,logo_url text,cover_image_url text,
     google_maps_url text,other_cities text[],archived_at timestamptz,verification_status text,is_published boolean,
     rejection_reason text,verification_document text);
    insert into public.profiles values(1,'active','private'),(2,'suspended','private');
    insert into public.clinics(id,owner_id,slug,verification_status,is_published,archived_at,other_cities,verification_document) values
     (1,1,'eligible','approved',true,null,array['Fictional City'],'private'),
     (2,1,'pending','pending',true,null,null,'private'),
     (3,1,'unpublished','approved',false,null,null,'private'),
     (4,1,'archived','approved',true,now(),null,'private'),
     (5,2,'suspended','approved',true,null,null,'private'),
     (6,42,'ownerless','approved',true,null,null,'private');
    alter table public.profiles enable row level security;
    alter table public.clinics enable row level security;
    grant select on public.clinics to anon,authenticated;
    create view public.public_clinics with (security_barrier=true,security_invoker=true) as
     select id,slug,clinic_name,facility_type,description,city,province,address,public_phone,public_email,website,working_hours,
       emergency_service,services,species,true as profile_verified,district,tehsil,logo_url,cover_image_url,google_maps_url
     from public.clinics where verification_status='approved' and is_published;
    grant all on public.public_clinics to anon,authenticated;
  `);
  await db.exec("set role anon");
  assert.equal((await db.query("select count(*)::int as n from public.public_clinics")).rows[0].n,0);
  await db.exec("reset role");
  await db.exec(migration);
  await db.exec("set role anon");
  assert.deepEqual((await db.query("select slug,other_cities from public.public_clinics")).rows,[{slug:"eligible",other_cities:["Fictional City"]}]);
  assert.equal((await db.query("select * from public.public_clinics where slug='suspended'")).rows.length,0);
  assert.equal((await db.query("select * from public.clinics")).rows.length,0);
  await assert.rejects(db.query("select private_contact from public.profiles"),{code:"42501"});
  await assert.rejects(db.query("select owner_id from public.public_clinics"),{code:"42703"});
  await assert.rejects(db.query("select verification_document from public.public_clinics"),{code:"42703"});
  await assert.rejects(db.query("update public.public_clinics set clinic_name='Not allowed'"),{code:"42501"});
  await db.exec("reset role; set role authenticated");
  assert.deepEqual((await db.query("select slug from public.public_clinics")).rows,[{slug:"eligible"}]);
  await assert.rejects(db.query("delete from public.public_clinics"),{code:"42501"});
 }finally{await db.close();}
});
