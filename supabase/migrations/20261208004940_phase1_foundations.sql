-- Phase 1 : profils, documents et membres.
-- Le corps du document n'est pas stocké ici. Il vivra plus tard, un compartiment par document Yjs.
-- Le schéma private n'est pas exposé par l'API Data (config api.schemas).

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to authenticated;
grant usage on schema private to service_role;

-- UUIDv7 : Postgres 17 n'a pas uuidv7() (réservé à Postgres 18).
create function private.uuid_v7()
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  unix_ms bigint;
  bytes bytea;
begin
  unix_ms := floor(extract(epoch from pg_catalog.clock_timestamp()) * 1000)::bigint;
  -- int8send est sur 8 octets ; les 6 derniers portent l'horodatage sur 48 bits.
  bytes := substring(pg_catalog.int8send(unix_ms) from 3 for 6) || extensions.gen_random_bytes(10);
  bytes := set_byte(bytes, 6, (get_byte(bytes, 6) & 15) | 112);
  bytes := set_byte(bytes, 8, (get_byte(bytes, 8) & 63) | 128);
  return encode(bytes, 'hex')::uuid;
end;
$$;

revoke all on function private.uuid_v7() from public;
grant execute on function private.uuid_v7() to authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  username text not null,
  avatar_url text,
  created_at timestamptz not null default pg_catalog.now(),
  constraint profiles_username_length check (char_length(username) between 1 and 80)
);

create table public.documents (
  id uuid primary key default private.uuid_v7(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'Sans titre',
  description text not null default '',
  visibility text not null default 'private',
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now(),
  deleted_at timestamptz,
  constraint documents_visibility_check check (visibility in ('private', 'invited', 'link')),
  constraint documents_title_length check (char_length(title) <= 200),
  constraint documents_description_length check (char_length(description) <= 8000)
);

create table public.document_members (
  id uuid primary key default private.uuid_v7(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null,
  joined_at timestamptz not null default pg_catalog.now(),
  constraint document_members_role_check check (role in ('owner', 'editor', 'reader')),
  constraint document_members_document_user_unique unique (document_id, user_id)
);

create index documents_owner_active_idx
  on public.documents (owner_id, updated_at desc)
  where deleted_at is null;

create index documents_owner_trash_idx
  on public.documents (owner_id, deleted_at desc)
  where deleted_at is not null;

create index document_members_user_idx
  on public.document_members (user_id);

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- username vient des métadonnées d'affichage. Il ne sert jamais à autoriser.
  insert into public.profiles (id, email, username)
  values (
    new.id,
    new.email,
    coalesce(
      nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'username', '')), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'utilisateur'
    )
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function private.handle_new_user();

create function private.add_owner_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.document_members (document_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end;
$$;

create trigger documents_add_owner
  after insert on public.documents
  for each row
  execute function private.add_owner_member();

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create trigger documents_touch_updated_at
  before update on public.documents
  for each row
  execute function private.touch_updated_at();

-- Rôle du compte courant sur un document. security definer pour éviter
-- la récursion RLS entre documents et document_members.
create function private.document_role(target_document uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.document_members as m
  where m.document_id = target_document
    and m.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function private.handle_new_user() from public;
revoke all on function private.add_owner_member() from public;
revoke all on function private.touch_updated_at() from public;
revoke all on function private.document_role(uuid) from public;

grant execute on function private.add_owner_member() to authenticated;
grant execute on function private.touch_updated_at() to authenticated;
grant execute on function private.document_role(uuid) to authenticated;

grant execute on function private.handle_new_user() to supabase_auth_admin;
grant usage on schema private to supabase_auth_admin;

revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.documents from public, anon, authenticated;
revoke all on table public.document_members from public, anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (username, avatar_url) on table public.profiles to authenticated;
grant select, insert, update on table public.documents to authenticated;
grant select on table public.document_members to authenticated;

grant select, insert, update, delete on table public.profiles to service_role;
grant select, insert, update, delete on table public.documents to service_role;
grant select, insert, update, delete on table public.document_members to service_role;

alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_members enable row level security;

create policy profiles_select
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy profiles_update
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy documents_insert
  on public.documents
  for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy documents_select
  on public.documents
  for select
  to authenticated
  using (
    -- Le propriétaire est visible dès l'insertion, avant que le trigger
    -- n'ajoute la ligne de membre lue par RETURNING.
    owner_id = (select auth.uid())
    or (
      deleted_at is null
      and (select private.document_role(id)) is not null
    )
  );

create policy documents_update
  on public.documents
  for update
  to authenticated
  using ((select private.document_role(id)) = 'owner')
  with check (
    (select private.document_role(id)) = 'owner'
    and owner_id = (select auth.uid())
  );

create policy document_members_select
  on public.document_members
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.document_role(document_id)) = 'owner'
  );
