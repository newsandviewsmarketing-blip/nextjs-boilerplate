-- VC-MASTER-013-A: read-only release readiness, run against each environment separately.
-- Do not treat a missing dependency as an empty dataset. No account or private record details returned.
with checks(name,passed) as (
 values
 ('Customer locations',to_regclass('public.customer_locations') is not null),
 ('Animal records',to_regclass('public.clinical_animals') is not null),
 ('Company services',to_regclass('public.company_service_offers') is not null),
 ('Company editor assignments',to_regclass('public.company_editor_assignments') is not null),
 ('Product master references',to_regclass('public.product_editor_master_references') is not null),
 ('Public leadership projection',to_regclass('public.public_company_leadership') is not null),
 ('Private inventory',to_regclass('public.company_product_inventory') is not null),
 ('Inventory count history',to_regclass('public.company_inventory_count_history') is not null),
 ('Independent customer preferences',to_regclass('public.customer_workspace_preferences') is not null),
 ('Appointment queue V2',to_regprocedure('public.claim_appointment_notification_batch_v2(integer)') is not null),
 ('Appointment acknowledgement V2',to_regprocedure('public.finish_appointment_notification_v2(uuid,uuid,text,text,boolean)') is not null),
 ('Category-specific evidence without legacy CNIC',exists(select 1 from information_schema.columns where table_schema='public' and table_name='registration_evidence' and column_name='cnic_number' and is_nullable='YES')),
 ('Clinic publication trigger',exists(select 1 from pg_trigger where tgrelid=to_regclass('public.clinics') and tgname='clinics_publication_readiness' and tgenabled<>'D')),
 ('Verified registration guard',coalesce(position('Verified active account required' in pg_get_functiondef(to_regprocedure('public.complete_registration_submission()')))>0,false)),
 ('Current membership guard',coalesce(position('cm.is_current' in pg_get_functiondef(to_regprocedure('public.company_has_permission(uuid,text)')))>0,false)),
 ('Anonymous registration submission blocked',coalesce(not has_function_privilege('anon',to_regprocedure('public.complete_registration_submission()'),'EXECUTE'),false)),
 ('Anonymous registration review blocked',coalesce(not has_function_privilege('anon',to_regprocedure('public.review_registration_submission(uuid,text,text,uuid,text)'),'EXECUTE'),false)),
 ('Appointment animal linkage',exists(select 1 from information_schema.columns where table_schema='public' and table_name='vet_appointments' and column_name='customer_animal_id')),
 ('Canonical regulatory linkage',exists(select 1 from information_schema.columns where table_schema='public' and table_name='product_regulatory' and column_name='company_id')),
 ('Company branding',exists(select 1 from information_schema.columns where table_schema='public' and table_name='company_profile_content' and column_name='brand_primary'))
)
select name,passed from checks order by passed,name;
