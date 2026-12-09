alter table public.company_profile_content add column if not exists business_classification jsonb
  check (business_classification is null or (jsonb_typeof(business_classification)='object' and length(business_classification::text)<=16000));
create or replace function public.save_company_profile_with_business_basics(
  p_company_id uuid, p_public jsonb, p_contacts jsonb, p_core jsonb, p_classification jsonb
) returns void language plpgsql security invoker set search_path=''
as $$
declare r jsonb; k jsonb;
begin
  if auth.uid() is null or not (public.is_admin() or public.company_has_permission(p_company_id,'company.manage')) then
    raise exception 'Company editing is not authorized.' using errcode='42501';
  end if;
  if p_classification is null or jsonb_typeof(p_classification) <> 'object' or length(p_classification::text)>16000 then raise exception 'Invalid business basics.'; end if;
  if jsonb_typeof(p_classification->'company_types') is distinct from 'array' or jsonb_typeof(p_classification->'company_business_basics') is distinct from 'array' then raise exception 'Invalid business basics.'; end if;
  if jsonb_array_length(p_classification->'company_types') not between 1 and 10 or jsonb_array_length(p_classification->'company_business_basics') not between 1 and 20 then raise exception 'Select business types and sectors.'; end if;
  for k in select value from jsonb_array_elements(p_classification->'company_types') loop
    if jsonb_typeof(k) <> 'string' or not (k #>> '{}') = any(array['Manufacturer','Importer','Exporter','Distributor','Wholesaler','Retailer','Supplier','Farm / Producer','Service Provider','Other']) then raise exception 'Invalid business type.'; end if;
  end loop;
  for r in select value from jsonb_array_elements(p_classification->'company_business_basics') loop
    if jsonb_typeof(r)<>'object' or jsonb_typeof(r->'sector') is distinct from 'string' or length(trim(r->>'sector')) not between 1 and 80 or jsonb_typeof(r->'categories') is distinct from 'array' then raise exception 'Invalid sector.'; end if;
    for k in select value from jsonb_array_elements(r->'categories') loop
      if jsonb_typeof(k)<>'string' or not (k #>> '{}') = any(array['Feed','Feed Additives','Nutrition & Supplements','Nutraceuticals','Veterinary Medicines','Vaccines','Biologicals','Disinfectants','Equipment','Diagnostics','Breeding & Genetics','Farming & Food Products','Veterinary Treatment','Other Products or Services']) then raise exception 'Invalid sector category.'; end if;
    end loop;
  end loop;
  perform public.save_company_profile_supplement(p_company_id,p_public,p_contacts,p_core);
  update public.company_profile_content set business_classification=jsonb_build_object(
    'company_types',p_classification->'company_types','company_business_basics',p_classification->'company_business_basics'),updated_at=now()
    where company_id=p_company_id;
  if not found then raise exception 'Company business basics could not be saved.'; end if;
end;
$$;
revoke all on function public.save_company_profile_with_business_basics(uuid,jsonb,jsonb,jsonb,jsonb) from public,anon;
grant execute on function public.save_company_profile_with_business_basics(uuid,jsonb,jsonb,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
