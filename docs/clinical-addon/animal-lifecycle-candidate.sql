-- REVIEW ONLY. Apply after candidate-schema.sql in an isolated DB, not production.
begin;
alter table public.clinical_animals
  add column birth_date date,
  add column birth_date_estimated boolean not null default false,
  add column lifecycle text not null default 'active' check (lifecycle in ('active','archived','deceased')),
  add column deceased_at timestamptz;
alter table public.clinical_animals add constraint clinical_birth_date_valid
  check (birth_date is null or birth_date>=date '1900-01-01' and birth_date<=current_date);
alter table public.clinical_animals add constraint clinical_birth_estimate_valid check (not birth_date_estimated or birth_date is not null);
alter table public.clinical_animals add constraint clinical_deceased_status_valid check ((lifecycle='deceased')=(deceased_at is not null));
create index clinical_animals_owner_page_idx on public.clinical_animals(owner_id,created_at desc,id);

-- Existing owner RLS remains. Owners cannot inject lifecycle fields or write arbitrary owner changes.
revoke insert on public.clinical_animals from authenticated;
grant insert(owner_id,name,species,breed,birth_date,birth_date_estimated) on public.clinical_animals to authenticated;

create schema if not exists private;
create table private.clinical_animal_lifecycle_events (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references public.clinical_animals(id),
  actor_id uuid not null references public.profiles(id),
  event text not null check(event in ('archived','restored','deceased','transfer_created','transfer_canceled','transfer_accepted')),
  occurred_at timestamptz not null default now()
);
create table private.clinical_animal_transfers (
  id uuid primary key default gen_random_uuid(),
  animal_id uuid not null references public.clinical_animals(id),
  from_owner uuid not null references public.profiles(id),
  to_owner uuid not null references public.profiles(id),
  mode text not null check(mode in ('sale','transfer')),
  status text not null default 'pending' check(status in ('pending','accepted','canceled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '7 days'),
  resolved_at timestamptz,
  check (from_owner<>to_owner)
);
create unique index single_pending_animal_transfer on private.clinical_animal_transfers(animal_id) where status='pending';
create index animal_transfer_to_owner_idx on private.clinical_animal_transfers(to_owner,status);
alter table private.clinical_animal_lifecycle_events enable row level security;
alter table private.clinical_animal_transfers enable row level security;
revoke all on private.clinical_animal_lifecycle_events,private.clinical_animal_transfers from public,anon,authenticated;

create function public.set_my_animal_lifecycle(p_id uuid,p_lifecycle text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.clinical_animals%rowtype;
begin
  select * into v from public.clinical_animals where id=p_id and owner_id=auth.uid()
    and exists(select 1 from public.profiles p where p.id=auth.uid() and p.account_status='active') for update;
  if not found then raise exception 'Animal not available'; end if;
  if p_lifecycle is null or p_lifecycle not in ('active','archived','deceased') then raise exception 'Invalid animal status'; end if;
  if p_lifecycle=v.lifecycle then return p_id; end if;
  if v.lifecycle='deceased' then raise exception 'Deceased record is retained and needs reviewed correction'; end if;
  with canceled as (
    update private.clinical_animal_transfers set status='canceled',resolved_at=clock_timestamp()
    where animal_id=p_id and status='pending' returning animal_id
  ) insert into private.clinical_animal_lifecycle_events(animal_id,actor_id,event)
    select animal_id,auth.uid(),'transfer_canceled' from canceled;
  update public.clinical_animals set lifecycle=p_lifecycle,
    deceased_at=case when p_lifecycle='deceased' then clock_timestamp() else null end where id=p_id;
  insert into private.clinical_animal_lifecycle_events(animal_id,actor_id,event)
  values(p_id,auth.uid(),case when p_lifecycle='active' then 'restored' else p_lifecycle end);
  return p_id;
end;
$$;

-- Supply a recipient's private account ID shared by that person. No directory/name/email lookup.
create function public.request_my_animal_transfer(p_id uuid,p_recipient uuid,p_mode text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v public.clinical_animals%rowtype; v_request uuid;
begin
  select * into v from public.clinical_animals where id=p_id and owner_id=auth.uid()
    and exists(select 1 from public.profiles p where p.id=auth.uid() and p.account_status='active') for update;
  if not found or v.lifecycle<>'active' then raise exception 'Animal not available'; end if;
  if p_mode is null or p_mode not in ('sale','transfer') or p_recipient is null or p_recipient=auth.uid() or not exists(
    select 1 from public.profiles where id=p_recipient and account_status='active'
  ) then raise exception 'Recipient account or transfer type is not available'; end if;
  with canceled as (
    update private.clinical_animal_transfers set status='canceled',resolved_at=clock_timestamp()
    where animal_id=p_id and status='pending' and expires_at<=clock_timestamp() returning animal_id
  ) insert into private.clinical_animal_lifecycle_events(animal_id,actor_id,event)
    select animal_id,auth.uid(),'transfer_canceled' from canceled;
  if exists(select 1 from private.clinical_animal_transfers where animal_id=p_id and status='pending')
    then raise exception 'A transfer is already pending'; end if;
  insert into private.clinical_animal_transfers(animal_id,from_owner,to_owner,mode)
     values(p_id,auth.uid(),p_recipient,p_mode) returning id into v_request;
  insert into private.clinical_animal_lifecycle_events(animal_id,actor_id,event) values(p_id,auth.uid(),'transfer_created');
  return v_request;
end;
$$;

create function public.respond_to_my_animal_transfer(p_transfer uuid,p_accept boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare t private.clinical_animal_transfers%rowtype; a public.clinical_animals%rowtype; v_actor uuid:=auth.uid();
begin
  if p_accept is null or not exists(select 1 from public.profiles where id=v_actor and account_status='active')
    then raise exception 'Transfer not available'; end if;
  select * into t from private.clinical_animal_transfers where id=p_transfer and
    (to_owner=v_actor or (not p_accept and from_owner=v_actor));
  if not found then raise exception 'Transfer not available'; end if;
  -- Always lock animal, then transfer. Archive and sale cannot commit simultaneously.
  select * into a from public.clinical_animals where id=t.animal_id for update;
  select * into t from private.clinical_animal_transfers where id=p_transfer for update;
  if not found or a.owner_id is distinct from t.from_owner or a.lifecycle<>'active'
    or t.status<>'pending' or t.expires_at<=clock_timestamp()
    then raise exception 'Transfer not available'; end if;
  if p_accept then
    update public.clinical_animals set owner_id=t.to_owner where id=t.animal_id;
  end if;
  update private.clinical_animal_transfers set status=case when p_accept then 'accepted' else 'canceled' end,
    resolved_at=clock_timestamp() where id=p_transfer;
  insert into private.clinical_animal_lifecycle_events(animal_id,actor_id,event)
    values(t.animal_id,v_actor,case when p_accept then 'transfer_accepted' else 'transfer_canceled' end);
  -- Prior encounters keep their original owner snapshot; transfer is not a history-sharing grant.
  return t.animal_id;
end;
$$;

create function public.list_my_pending_animal_transfers()
returns table(id uuid,animal_name text,species text,mode text,expires_at timestamptz,direction text)
language sql stable security definer set search_path='' as $$
  select t.id,a.name,a.species,t.mode,t.expires_at,
    case when t.to_owner=auth.uid() then 'incoming' else 'outgoing' end
  from private.clinical_animal_transfers t join public.clinical_animals a on a.id=t.animal_id
  where auth.uid() in (t.from_owner,t.to_owner) and a.owner_id=t.from_owner and a.lifecycle='active'
    and t.status='pending' and t.expires_at>now()
    and exists(select 1 from public.profiles p where p.id=auth.uid() and p.account_status='active')
  order by t.created_at desc limit 50
$$;

revoke all on function public.set_my_animal_lifecycle(uuid,text),public.request_my_animal_transfer(uuid,uuid,text),
 public.respond_to_my_animal_transfer(uuid,boolean),public.list_my_pending_animal_transfers() from public,anon,authenticated;
grant execute on function public.set_my_animal_lifecycle(uuid,text),public.request_my_animal_transfer(uuid,uuid,text),
 public.respond_to_my_animal_transfer(uuid,boolean),public.list_my_pending_animal_transfers() to authenticated;
commit;
