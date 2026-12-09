-- READ ONLY; run in each environment after the existing full workspace preflight.
with required(name) as (values ('public.customer_workspace_preferences'),('public.company_inventory_count_history'),('public.company_product_inventory'),('public.customer_locations'),('public.clinical_animals'),('public.public_company_directory'),('public.public_laboratories'),('public.public_jobs'),('public.public_company_leadership'),('public.company_service_offers'),('public.company_editor_assignments'),('public.product_editor_master_references'))
select name, to_regclass(name) is not null as present from required order by name;
with required(name) as (values ('public.save_customer_workspace_preferences(text,text)'),('public.save_company_product_inventory(uuid,uuid,integer,text,integer)'),('public.company_has_permission(uuid,text)'))
select name,to_regprocedure(name) is not null as present from required order by name;
select n.nspname as schema, c.relname as relation,c.relrowsecurity as rls_enabled,has_table_privilege('anon',c.oid,'SELECT') as anon_select,has_table_privilege('authenticated',c.oid,'INSERT') as direct_insert,has_table_privilege('authenticated',c.oid,'UPDATE') as direct_update,has_table_privilege('authenticated',c.oid,'DELETE') as direct_delete
from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('customer_workspace_preferences','company_inventory_count_history','company_product_inventory') order by c.relname;
select version,name from supabase_migrations.schema_migrations where version in ('20261209170000','20261209180000') order by version;
-- Notification upgrade: review signatures, columns and existing queue state before migration.
select to_regprocedure('public.claim_appointment_notification_batch_v2(integer)') as v2_claim,
 to_regprocedure('public.finish_appointment_notification_v2(uuid,uuid,text,text,boolean)') as v2_finish;
select column_name from information_schema.columns where table_schema='public' and table_name='appointment_notification_outbox' and column_name in ('claim_token','first_attempt_at');
select delivery_status,count(*) from public.appointment_notification_outbox group by delivery_status order by delivery_status;
select version,name from supabase_migrations.schema_migrations where version='20261209200000';
