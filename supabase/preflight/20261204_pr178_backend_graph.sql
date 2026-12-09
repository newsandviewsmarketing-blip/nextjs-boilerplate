-- Vet-Connect PR #178. Run read-only against the separately verified staging target.
-- This only reads PostgreSQL catalog metadata. It is not a migration or an approval to deploy.
with expected(phase, relation_name, required_rls, private_or_sensitive) as (values
  ('foundation','public.profiles',true,true),
  ('foundation','public.user_roles',true,true),
  ('registration','public.registration_completion_gate',true,true),
  ('registration','public.registration_profile_details',true,true),
  ('practice','public.veterinarian_profiles',true,true),
  ('practice','public.veterinarian_appointment_availability',true,true),
  ('practice','public.vet_practice_service_items',true,true),
  ('practice','public.vet_practice_service_scope_reviews',true,true),
  ('practice','public.vet_practice_service_drafts',true,true),
  ('clinic','public.clinics',true,true),
  ('clinic','public.clinic_members',true,true),
  ('booking','public.vet_appointments',true,true),
  ('booking','public.clinic_appointment_requests',true,true),
  ('test checkout','private.vc_checkout_test_accounts',true,true),
  ('test checkout','private.vc_checkout_test_animals',true,true),
  ('test checkout','private.vc_checkout_tests',true,true),
  ('test checkout','private.vc_checkout_test_events',true,true),
  ('clinical preview','public.clinical_animals',true,true),
  ('clinical preview','public.clinical_species_grants',true,true),
  ('clinical preview','public.clinical_encounters',true,true),
  ('clinical preview','private.clinical_animal_transfers',true,true),
  ('clinical preview','private.clinical_animal_lifecycle_events',true,true),
  ('clinical preview','private.clinical_test_checkout_animals',true,true),
  ('clinical preview','private.clinical_published_test_visits',true,true)
)
select e.phase,e.relation_name,
  case when c.oid is null then 'missing'
       when e.required_rls and not c.relrowsecurity then 'rls_missing'
       when e.private_or_sensitive and has_table_privilege('anon',c.oid,'SELECT') then 'review_anon_table_select'
       else 'present_catalog_checks_only' end as result,
  coalesce(c.relrowsecurity,false) as row_security,
  case when c.oid is not null then has_table_privilege('anon',c.oid,'SELECT') end as anon_table_select
from expected e left join pg_class c on c.oid=to_regclass(e.relation_name)
order by e.phase,e.relation_name;

with expected(table_name,column_name,target_name) as (values
 ('public.clinical_animals','owner_id','public.profiles'),
 ('public.clinical_encounters','animal_id','public.clinical_animals'),
 ('public.clinical_encounters','owner_id','public.profiles'),
 ('public.clinical_encounters','veterinarian_id','public.profiles'),
 ('public.clinical_encounters','appointment_id','public.vet_appointments'),
 ('public.clinical_species_grants','veterinarian_id','public.profiles'),
 ('private.vc_checkout_tests','appointment_id','public.vet_appointments'),
 ('private.vc_checkout_tests','animal_id','private.vc_checkout_test_animals'),
 ('private.clinical_test_checkout_animals','appointment_id','private.vc_checkout_tests'),
 ('private.clinical_test_checkout_animals','animal_id','public.clinical_animals'),
 ('private.clinical_test_checkout_animals','owner_at_booking','public.profiles'),
 ('private.clinical_animal_transfers','animal_id','public.clinical_animals'),
 ('private.clinical_animal_transfers','from_owner','public.profiles'),
 ('private.clinical_animal_transfers','to_owner','public.profiles'),
 ('private.clinical_published_test_visits','encounter_id','public.clinical_encounters')
)
select e.*, case when to_regclass(e.table_name) is null or to_regclass(e.target_name) is null then 'relation_missing'
  when exists(select 1 from pg_constraint k join pg_attribute a
    on a.attrelid=k.conrelid and a.attnum=k.conkey[1]
    where k.contype='f' and k.convalidated and array_length(k.conkey,1)=1
      and k.conrelid=to_regclass(e.table_name) and k.confrelid=to_regclass(e.target_name) and a.attname=e.column_name)
    then 'validated_fk' else 'fk_missing_or_unvalidated' end as result
from expected e order by e.table_name,e.column_name;

with expected(signature,anon_should_execute,auth_should_execute) as (values
 ('public.reconcile_synthetic_checkout(uuid,text,bigint,text)',false,false),
 ('public.link_my_test_checkout_animal(uuid,uuid)',false,true),
 ('public.get_my_test_visit_record(uuid)',false,true),
 ('public.publish_my_test_visit(uuid,text,text,date)',false,true),
 ('public.company_id_from_legacy_user(uuid)',false,false)
)
select signature,
 case when p.oid is null then 'missing'
      when has_function_privilege('anon',p.oid,'EXECUTE') is distinct from anon_should_execute
        or has_function_privilege('authenticated',p.oid,'EXECUTE') is distinct from auth_should_execute
        then 'grant_mismatch'
      else 'execute_grant_matches' end as result
from expected left join pg_proc p on p.oid=to_regprocedure(signature)
order by signature;

-- Catalog checks do not prove row ownership, no column-level exposure, safe storage or effective runtime policies.
-- Before Preview: run actual allow/deny tests for each actor, private attachment checks and protected mobile flow.
