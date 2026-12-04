-- REVIEW ONLY, in isolated staging after managed clinic records and the synthetic checkout migration.
begin;
create table private.clinic_test_account_links (
  clinic_id uuid not null references public.clinics(id),
  requester_id uuid not null references public.profiles(id),
  clinic_customer_id uuid not null,
  primary key(clinic_id,requester_id),
  foreign key (clinic_id,clinic_customer_id) references public.clinic_customers(clinic_id,id)
);
create table private.clinic_test_settlements (
  appointment_id uuid primary key references public.vet_appointments(id),
  clinic_id uuid not null references public.clinics(id),
  requester_id uuid not null references public.profiles(id),
  veterinarian_id uuid not null references public.profiles(id),
  invoice_id uuid not null unique,
  event_id text not null unique,
  received_paisa bigint not null check(received_paisa>0),
  platform_paisa bigint not null check(platform_paisa=received_paisa/10),
  provider_paisa bigint not null check(provider_paisa=received_paisa-platform_paisa),
  recorded_at timestamptz not null default now(),
  foreign key (clinic_id,invoice_id) references public.clinic_invoices(clinic_id,id)
);
alter table private.clinic_test_account_links enable row level security;
alter table private.clinic_test_settlements enable row level security;
revoke all on private.clinic_test_account_links,private.clinic_test_settlements from public,anon,authenticated,service_role;

create function public.complete_clinic_test_appointment(p_appointment uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  a public.vet_appointments%rowtype;
  v_request uuid;
  v_clinic_owner uuid;
  u uuid:=auth.uid();
begin
  select clinic_request_id into v_request from public.vet_appointments where id=p_appointment;
  if v_request is null or not private.vc_checkout_test_customer(u) then raise exception 'Clinic test appointment not available'; end if;
  perform 1 from public.clinic_appointment_requests where id=v_request for update;
  select * into a from public.vet_appointments where id=p_appointment and clinic_request_id=v_request for update;
  if not found or a.clinic_id is null or not private.vc_checkout_test_customer(a.requester_id)
       or not private.vc_checkout_test_customer(a.veterinarian_user_id) then raise exception 'Clinic test appointment not available'; end if;
  select owner_id into v_clinic_owner from public.clinics where id=a.clinic_id;
  if not private.vc_checkout_test_customer(v_clinic_owner)
    or not (u=v_clinic_owner or (u=a.veterinarian_user_id and exists(
       select 1 from public.clinic_members m where m.clinic_id=a.clinic_id and m.professional_user_id=u and m.membership_status='active'
    ))) then raise exception 'Clinic owner or assigned active team member required'; end if;
  if a.status='completed' then return a.id; end if;
  if a.status<>'scheduled' or a.ends_at>clock_timestamp() then raise exception 'Only a finished scheduled test visit can be completed'; end if;
  update public.clinic_appointment_requests set status='completed' where id=v_request and clinic_id=a.clinic_id and status='scheduled';
  if not found or not exists(select 1 from public.vet_appointments v where v.id=a.id and v.status='completed') then
    raise exception 'Clinic calendar did not confirm completion';
  end if;
  return a.id;
end;
$$;

create function public.record_clinic_test_settlement(p_appointment uuid,p_event text,p_amount_paisa bigint,
 p_currency text,p_provider_terms boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  a public.vet_appointments%rowtype;
  v private.clinic_test_settlements%rowtype;
  v_owner uuid;
  v_customer uuid;
  v_name text;
  v_invoice uuid;
  v_due bigint;
begin
  if p_provider_terms is distinct from true or p_currency is distinct from 'PKR' or p_event is null
     or p_event !~ '^fixture_[a-zA-Z0-9_-]{6,110}$' then raise exception 'Approved synthetic settlement is required'; end if;
  select * into a from public.vet_appointments where id=p_appointment for update;
  if not found or a.clinic_request_id is null or a.clinic_id is null or a.status<>'completed'
    or not private.vc_checkout_test_customer(a.requester_id)
    or not private.vc_checkout_test_customer(a.veterinarian_user_id) then raise exception 'Completed clinic test visit required'; end if;
  select owner_id into v_owner from public.clinics where id=a.clinic_id;
  if not private.vc_checkout_test_customer(v_owner) then raise exception 'Clinic test account required'; end if;
  v_due:=(a.fee_pkr*100)::bigint;
  if v_due<=0 or p_amount_paisa is distinct from v_due then raise exception 'Amount differs from the confirmed clinic fee'; end if;
  select * into v from private.clinic_test_settlements where appointment_id=a.id;
  if found then
    if v.event_id=p_event and v.received_paisa=p_amount_paisa then return v.invoice_id; end if;
    raise exception 'Settlement already recorded';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('test-clinic-customer:'||a.clinic_id::text||':'||a.requester_id::text,0));
  select clinic_customer_id into v_customer from private.clinic_test_account_links
    where clinic_id=a.clinic_id and requester_id=a.requester_id;
  if not found then
    select coalesce(nullif(left(btrim(full_name),180),''),'Test customer') into v_name from public.profiles where id=a.requester_id;
    insert into public.clinic_customers(clinic_id,display_name) values(a.clinic_id,v_name) returning id into v_customer;
    insert into private.clinic_test_account_links values(a.clinic_id,a.requester_id,v_customer);
  end if;
  insert into public.clinic_invoices(clinic_id,customer_id,invoice_number,currency,total)
    values(a.clinic_id,v_customer,'TEST-'||a.id::text,'PKR',v_due::numeric/100) returning id into v_invoice;
  insert into public.clinic_payments(clinic_id,invoice_id,reference,amount) values(a.clinic_id,v_invoice,p_event,v_due::numeric/100);
  insert into private.clinic_test_settlements(appointment_id,clinic_id,requester_id,veterinarian_id,
    invoice_id,event_id,received_paisa,platform_paisa,provider_paisa)
  values(a.id,a.clinic_id,a.requester_id,a.veterinarian_user_id,v_invoice,p_event,v_due,v_due/10,v_due-v_due/10);
  return v_invoice;
end;
$$;

create function public.get_my_clinic_test_statement(p_appointment uuid)
returns table(reference text,received_paisa bigint,platform_paisa bigint,provider_paisa bigint)
language sql stable security definer set search_path='' as $$
  select i.invoice_number,s.received_paisa,
    case when auth.uid() in(c.owner_id,s.veterinarian_id) then s.platform_paisa end,
    case when auth.uid() in(c.owner_id,s.veterinarian_id) then s.provider_paisa end
  from private.clinic_test_settlements s join public.clinics c on c.id=s.clinic_id
  join public.clinic_invoices i on i.id=s.invoice_id and i.clinic_id=s.clinic_id
  where s.appointment_id=p_appointment and private.vc_checkout_test_customer(auth.uid())
    and auth.uid() in(s.requester_id,c.owner_id,s.veterinarian_id)
$$;

revoke all on function public.complete_clinic_test_appointment(uuid),
 public.record_clinic_test_settlement(uuid,text,bigint,text,boolean),public.get_my_clinic_test_statement(uuid)
 from public,anon,authenticated,service_role;
grant execute on function public.complete_clinic_test_appointment(uuid),public.get_my_clinic_test_statement(uuid) to authenticated;
grant execute on function public.record_clinic_test_settlement(uuid,text,bigint,text,boolean) to service_role;
commit;
