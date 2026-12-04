-- PR #178. Metadata-only: no data rows, grants, or changes.
-- Run against dedicated staging. A missing mandatory prerequisite blocks app release.
with required(scope, name) as (values
  ('identity','profiles'),
  ('identity','user_roles'),
  ('identity','professional_profiles'),
  ('identity','professional_education'),
  ('identity','veterinarian_profiles'),
  ('registration','registration_completion_gate'),
  ('registration','registration_profile_details'),
  ('clinic','clinics'),
  ('clinic','clinic_members'),
  ('clinic','clinic_appointment_requests'),
  ('scheduler','consultation_preferences'),
  ('scheduler','veterinarian_appointment_availability'),
  ('scheduler','vet_appointments'),
  ('practice','vet_practice_preferences'),
  ('practice','vet_practice_service_items'),
  ('practice','public_vet_practice_service_items'),
  ('practice draft','vet_practice_service_drafts'),
  ('future selected-treatment gate','clinical_species_grants')
)
select scope, name, to_regclass('public.' || name) is not null as present
from required
order by scope, name;

-- Verify that extension and routine dependencies are installed before versioned migrations.
select
  to_regprocedure('public.get_my_vet_practice_intent()') is not null as practice_preference_rpc,
  to_regprocedure('public.get_veterinarian_open_slots(uuid,date)') is not null as direct_slot_rpc,
  to_regprocedure('public.request_veterinarian_appointment(uuid,uuid,date,time,text,text,text,text,text,text)') is not null as legacy_direct_request_rpc,
  to_regprocedure('public.confirm_clinic_appointment_request(uuid,uuid,date,time,numeric,text)') is not null as clinic_confirmation_rpc;

-- Never assume service categories or advertised animal types confer authorization.
-- A future service-specific treatment booking needs a separately reviewed species
-- and service scope, an immutable fee/mode snapshot, and compatible slot rules.
