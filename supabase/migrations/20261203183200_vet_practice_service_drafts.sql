begin;

-- One unpublished, private working form per veterinarian account.
create table public.vet_practice_service_drafts (
  veterinarian_user_id uuid primary key references public.veterinarian_profiles(user_id) on delete cascade,
  revision uuid not null,
  draft jsonb not null,
  updated_at timestamptz not null default now(),
  constraint vet_practice_service_drafts_payload_check check (
    jsonb_typeof(draft) = 'object'
    and octet_length(draft::text) <= 6000
    and draft ?& array['token','sector','categories','species','other','name','delivery','price','fee']
    and (draft - array['token','sector','categories','species','other','name','delivery','price','fee']) = '{}'::jsonb
    and jsonb_typeof(draft->'token') = 'string'
    and draft->>'token' = revision::text
    and jsonb_typeof(draft->'sector') = 'string'
    and case when jsonb_typeof(draft->'categories') = 'array' then jsonb_array_length(draft->'categories') <= 8 else false end
    and case when jsonb_typeof(draft->'species') = 'array' then jsonb_array_length(draft->'species') <= 8 else false end
    and jsonb_typeof(draft->'other') = 'string'
    and jsonb_typeof(draft->'name') = 'string'
    and jsonb_typeof(draft->'delivery') = 'string'
    and jsonb_typeof(draft->'price') = 'string'
    and jsonb_typeof(draft->'fee') = 'string'
    and char_length(draft->>'name') <= 100
    and char_length(draft->>'other') <= 60
    and char_length(draft->>'fee') <= 11
  )
);

alter table public.vet_practice_service_drafts enable row level security;
revoke all on public.vet_practice_service_drafts from public, anon, authenticated;
grant select, delete on public.vet_practice_service_drafts to authenticated;
grant insert (veterinarian_user_id, revision, draft),
      update (revision, draft, updated_at)
  on public.vet_practice_service_drafts to authenticated;

create policy vet_service_drafts_owner_read on public.vet_practice_service_drafts
  for select to authenticated using (
    veterinarian_user_id = (select auth.uid())
    and (select public.is_account_active()) and (select public.has_account_role('veterinarian'))
  );
create policy vet_service_drafts_owner_insert on public.vet_practice_service_drafts
  for insert to authenticated with check (
    veterinarian_user_id = (select auth.uid())
    and (select public.is_account_active()) and (select public.has_account_role('veterinarian'))
  );
create policy vet_service_drafts_owner_update on public.vet_practice_service_drafts
  for update to authenticated using (
    veterinarian_user_id = (select auth.uid())
    and (select public.is_account_active()) and (select public.has_account_role('veterinarian'))
  ) with check (
    veterinarian_user_id = (select auth.uid())
    and (select public.is_account_active()) and (select public.has_account_role('veterinarian'))
  );
create policy vet_service_drafts_owner_delete on public.vet_practice_service_drafts
  for delete to authenticated using (
    veterinarian_user_id = (select auth.uid())
    and (select public.is_account_active()) and (select public.has_account_role('veterinarian'))
  );

comment on table public.vet_practice_service_drafts is
  'Private working form for a new catalogue service; never feeds public listings or booking and stores no publication choice.';

commit;
