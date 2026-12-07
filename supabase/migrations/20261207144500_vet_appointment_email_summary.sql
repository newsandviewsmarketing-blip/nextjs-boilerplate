begin;

create or replace function public.enqueue_appointment_notification(p_appointment_id uuid,p_recipient_id uuid,p_event_type text,p_event_ref text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_subject text;
  v_body text;
  v_booking record;
begin
  if p_recipient_id is null then return; end if;
  select u.email into v_email from auth.users u where u.id=p_recipient_id;
  if nullif(btrim(v_email),'') is null then return; end if;
  v_subject:=case p_event_type
    when 'request_received' then 'New VetConnect appointment request'
    when 'appointment_confirmed' then 'VetConnect appointment confirmed'
    when 'appointment_declined' then 'VetConnect appointment update'
    when 'appointment_cancelled' then 'VetConnect appointment cancelled'
    when 'appointment_rescheduled' then 'VetConnect appointment time changed'
    else 'VetConnect appointment completed' end;
  v_body:=case p_event_type
    when 'request_received' then 'A customer sent you an appointment request. Sign in to review and respond.'
    when 'appointment_confirmed' then 'Your veterinarian confirmed the appointment. Sign in to view the time and details.'
    when 'appointment_declined' then 'The veterinarian declined the appointment request. Sign in to review your appointments.'
    when 'appointment_cancelled' then 'An appointment was cancelled. Sign in to review your appointment workspace.'
    when 'appointment_rescheduled' then 'The clinic or veterinarian changed the appointment time. Sign in to review the updated time.'
    else 'Your veterinarian marked the appointment completed. Sign in to view your appointment history.' end;
  if p_event_type = 'request_received' then
    select a.contact_name, a.booking_mode, a.starts_at,
      nullif(btrim(to_jsonb(a)->'service_offer_snapshot'->>'name'), '') as service_name
    into v_booking
    from public.vet_appointments a
    where a.id = p_appointment_id
      and a.veterinarian_user_id = p_recipient_id;

    if not found then return; end if;

    v_body := concat_ws(E'\n',
      'A customer sent you an appointment request. Sign in to review and respond.',
      '',
      'Booking reference: ' || p_appointment_id::text,
      'Customer: ' || coalesce(nullif(regexp_replace(btrim(v_booking.contact_name), '[[:cntrl:]]+', ' ', 'g'), ''), 'Not supplied'),
      'Visit type: ' || case v_booking.booking_mode
        when 'online' then 'Online consultation'
        when 'home_visit' then 'Home visit'
        when 'farm_visit' then 'Farm visit'
        else 'Clinic visit' end,
      case when v_booking.service_name is not null then
        'Service: ' || left(regexp_replace(v_booking.service_name, '[[:cntrl:]]+', ' ', 'g'), 160) end,
      'Requested time: ' || to_char(v_booking.starts_at at time zone 'Asia/Karachi', 'DD Mon YYYY, HH24:MI') || ' PKT'
    );
  end if;

  insert into public.appointment_notification_outbox(
    appointment_id,recipient_profile_id,recipient_email,event_type,idempotency_key,subject,body_text
  ) values (
    p_appointment_id,p_recipient_id,v_email,p_event_type,
    p_appointment_id::text||':'||p_recipient_id::text||':'||p_event_type||':'||coalesce(p_event_ref,''),v_subject,v_body
  ) on conflict (idempotency_key) do nothing;
end;
$$;
revoke all on function public.enqueue_appointment_notification(uuid,uuid,text,text) from public,anon,authenticated,service_role;

commit;
