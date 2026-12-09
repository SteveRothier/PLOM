-- Collaboration : un éditeur écrit, un lecteur non.
-- Le texte ouvert voyage en opérations Yjs. L'instantané JSON reste dans compartments.content.

create function private.can_write_document(target_document uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.document_role(target_document) in ('owner', 'editor');
$$;

revoke all on function private.can_write_document(uuid) from public;
grant execute on function private.can_write_document(uuid) to authenticated;

-- Un éditeur peut changer le titre. Il ne change ni le propriétaire, ni la visibilité, ni la suppression.
create function private.guard_document_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor text;
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'owner_id is immutable';
  end if;

  actor := private.document_role(old.id);
  if actor is distinct from 'owner' then
    if new.visibility is distinct from old.visibility
       or new.deleted_at is distinct from old.deleted_at then
      raise exception 'editors cannot change document rights';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.guard_document_update() from public;
grant execute on function private.guard_document_update() to authenticated;

create trigger documents_guard_update
  before update on public.documents
  for each row
  execute function private.guard_document_update();

drop policy documents_update on public.documents;

create policy documents_update
  on public.documents
  for update
  to authenticated
  using ((select private.document_role(id)) in ('owner', 'editor'))
  with check ((select private.document_role(id)) in ('owner', 'editor'));

drop policy compartments_insert on public.compartments;
drop policy compartments_update on public.compartments;
drop policy compartments_delete on public.compartments;

create policy compartments_insert
  on public.compartments
  for insert
  to authenticated
  with check ((select private.can_write_document(document_id)));

create policy compartments_update
  on public.compartments
  for update
  to authenticated
  using ((select private.can_write_document(document_id)))
  with check ((select private.can_write_document(document_id)));

create policy compartments_delete
  on public.compartments
  for delete
  to authenticated
  using ((select private.can_write_document(document_id)));

-- Les noms des personnes qui partagent un document.
create policy profiles_select_collaborators
  on public.profiles
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.document_members as mine
      join public.document_members as theirs
        on theirs.document_id = mine.document_id
      where mine.user_id = (select auth.uid())
        and theirs.user_id = profiles.id
    )
  );

create unique index profiles_email_lower_idx
  on public.profiles (lower(email))
  where email is not null;

create table public.compartment_ops (
  id bigint generated always as identity primary key,
  compartment_id uuid not null references public.compartments (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  bytes bytea not null,
  created_at timestamptz not null default pg_catalog.now()
);

create index compartment_ops_compartment_idx
  on public.compartment_ops (compartment_id, id);

create index compartment_ops_document_idx
  on public.compartment_ops (document_id, id);

create function private.stamp_op_author()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.author_id := auth.uid();
  return new;
end;
$$;

revoke all on function private.stamp_op_author() from public;
grant execute on function private.stamp_op_author() to authenticated;

create trigger compartment_ops_stamp_author
  before insert on public.compartment_ops
  for each row
  execute function private.stamp_op_author();

revoke all on table public.compartment_ops from public, anon, authenticated;
grant select, insert on table public.compartment_ops to authenticated;
grant select, insert, update, delete on table public.compartment_ops to service_role;

alter table public.compartment_ops enable row level security;
alter table public.compartment_ops replica identity full;
alter table public.compartments replica identity full;

create policy compartment_ops_select
  on public.compartment_ops
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.documents as d
      where d.id = compartment_ops.document_id
        and (
          d.owner_id = (select auth.uid())
          or (
            d.deleted_at is null
            and (select private.document_role(d.id)) is not null
          )
        )
    )
  );

create policy compartment_ops_insert
  on public.compartment_ops
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_write_document(document_id))
    and exists (
      select 1
      from public.compartments as c
      where c.id = compartment_id
        and c.document_id = compartment_ops.document_id
    )
  );

-- Première opération, une seule fois, même si deux personnes ouvrent ensemble.
create function public.ensure_compartment_seed(
  target_compartment uuid,
  target_document uuid,
  payload text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select private.can_write_document(target_document)) then
    raise exception 'not_writer';
  end if;

  if not exists (
    select 1
    from public.compartments as c
    where c.id = target_compartment
      and c.document_id = target_document
  ) then
    raise exception 'missing_compartment';
  end if;

  perform 1
  from public.compartments
  where id = target_compartment
  for update;

  if not exists (
    select 1
    from public.compartment_ops
    where compartment_id = target_compartment
  ) then
    insert into public.compartment_ops (compartment_id, document_id, author_id, bytes)
    values (
      target_compartment,
      target_document,
      auth.uid(),
      decode(payload, 'base64')
    );
  end if;
end;
$$;

revoke all on function public.ensure_compartment_seed(uuid, uuid, text) from public;
grant execute on function public.ensure_compartment_seed(uuid, uuid, text) to authenticated;

-- Le propriétaire relie un compte déjà inscrit.
create function public.invite_document_member(
  target_document uuid,
  target_email text,
  target_role text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  found uuid;
  found_name text;
begin
  if target_role not in ('editor', 'reader') then
    raise exception 'invalid_role';
  end if;

  if (select private.document_role(target_document)) is distinct from 'owner' then
    raise exception 'not_owner';
  end if;

  select p.id, p.username
    into found, found_name
  from public.profiles as p
  where lower(p.email) = lower(pg_catalog.btrim(target_email))
  limit 1;

  if found is null then
    raise exception 'unknown_account';
  end if;

  if found = (select auth.uid()) then
    raise exception 'already_owner';
  end if;

  insert into public.document_members (document_id, user_id, role)
  values (target_document, found, target_role)
  on conflict (document_id, user_id) do update
    set role = excluded.role
    where public.document_members.role <> 'owner';

  return found_name;
end;
$$;

revoke all on function public.invite_document_member(uuid, text, text) from public;
grant execute on function public.invite_document_member(uuid, text, text) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.compartment_ops;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.compartments;
exception
  when duplicate_object then null;
end $$;
