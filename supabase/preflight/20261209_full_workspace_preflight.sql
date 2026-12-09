-- Read-only: run separately on staging and production before release.
-- Missing rows/objects are deployment blockers, not evidence of an empty dataset.
with required(name) as (values
 ('public.profiles'),('public.registration_completion_gate'),('public.registration_profile_details'),
 ('public.registration_evidence'),('public.veterinarian_profiles'),('public.professional_profiles'),
 ('public.customer_locations'),('public.clinical_animals'),('public.vet_appointments'),
 ('public.vet_practice_preferences'),('public.vet_practice_service_items'),('public.consultation_sessions'),
 ('public.companies'),('public.company_members'),('public.company_profile_content'),('public.company_private_contacts'),
 ('public.company_editor_assignments'),('public.company_service_offers'),('public.product_editor_master_references'),
 ('public.products'),('public.product_regulatory'),('public.product_inquiries'),('public.public_company_leadership'),('public.company_product_inventory'))
select name, to_regclass(name) is not null as present from required order by name;
with required(t,c) as (values ('product_inquiries','requested_quantity'),('product_inquiries','delivery_city'),('product_inquiries','delivery_address'),('vet_appointments','customer_animal_id'),('vet_appointments','service_offer_snapshot'),('company_profile_content','business_classification'),('company_profile_content','brand_primary'),('company_private_contacts','is_active'),('product_regulatory','company_id'))
select t,c,exists(select 1 from information_schema.columns where table_schema='public' and table_name=t and column_name=c) as present from required;
with required(name) as (values ('public.company_has_permission(uuid,text)'),('public.get_my_company_workspaces()'),('public.can_assign_company_editor(uuid)'),('public.request_veterinarian_appointment_for_animal(uuid,uuid,date,time,text,text,text,text,uuid,text)'),('public.get_veterinarian_open_slots(uuid,date)'),('public.save_company_product_inventory(uuid,uuid,integer,text,integer)'),('public.save_customer_preferences(text,text)'))
select name,to_regprocedure(name) is not null as present from required;
select position('cm.is_current' in pg_get_functiondef('public.company_has_permission(uuid,text)'::regprocedure))>0 as current_member_guard;
select version,name from supabase_migrations.schema_migrations where version in ('20261207122500','20261207144500','20261209064225','20261209080500','20261209080600','20261209084200','20261209085000','20261209143000','20261209151000','20261209155500','20261209170000') order by version;
