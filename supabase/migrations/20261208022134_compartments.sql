-- Compartiments d'un document. Le texte est un JSON Tiptap par compartiment.
-- Pas de Yjs : la collaboration pourra remplacer le contenu plus tard
-- sans reconstruire l'arbre.

create table public.compartments (
  id uuid primary key default private.uuid_v7(),
  document_id uuid not null references public.documents (id) on delete cascade,
  parent_id uuid references public.compartments (id) on delete cascade,
  type text not null check (type in ('section', 'idea', 'fiche')),
  title text not null default '',
  position integer not null default 0 check (position >= 0),
  content jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb,
  fields jsonb not null default '[]'::jsonb,
  collapsed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index compartments_tree_idx
  on public.compartments (document_id, parent_id, position);

create trigger compartments_touch
  before update on public.compartments
  for each row
  execute function private.touch_updated_at();

-- Même document, pas de cycle, document_id immuable.
create function private.guard_compartment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent_document uuid;
  parent_parent uuid;
  walk uuid;
  depth integer := 0;
begin
  if tg_op = 'UPDATE' and new.document_id is distinct from old.document_id then
    raise exception 'document_id is immutable';
  end if;

  if new.parent_id is not null then
    if new.parent_id = new.id then
      raise exception 'compartment cannot parent itself';
    end if;

    select c.document_id, c.parent_id
      into parent_document, parent_parent
    from public.compartments as c
    where c.id = new.parent_id;

    if parent_document is null then
      raise exception 'parent compartment is missing';
    end if;

    if parent_document is distinct from new.document_id then
      raise exception 'parent belongs to another document';
    end if;

    walk := parent_parent;
    while walk is not null loop
      depth := depth + 1;
      if depth > 32 then
        raise exception 'compartment tree is too deep';
      end if;
      if walk = new.id then
        raise exception 'compartment cycle';
      end if;
      select c.parent_id into walk
      from public.compartments as c
      where c.id = walk;
    end loop;
  end if;

  return new;
end;
$$;

create trigger compartments_guard
  before insert or update on public.compartments
  for each row
  execute function private.guard_compartment();

-- Le document récemment modifié remonte dans les récents.
create function private.touch_document_from_compartment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.documents
  set updated_at = pg_catalog.now()
  where id = coalesce(new.document_id, old.document_id);
  return null;
end;
$$;

create trigger compartments_touch_document
  after insert or update or delete on public.compartments
  for each row
  execute function private.touch_document_from_compartment();

revoke all on function private.guard_compartment() from public;
revoke all on function private.touch_document_from_compartment() from public;

grant execute on function private.guard_compartment() to authenticated;
grant execute on function private.touch_document_from_compartment() to authenticated;

revoke all on table public.compartments from public, anon, authenticated;

grant select, insert, update, delete on table public.compartments to authenticated;
grant select, insert, update, delete on table public.compartments to service_role;

alter table public.compartments enable row level security;

create policy compartments_select
  on public.compartments
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.documents as d
      where d.id = compartments.document_id
        and (
          d.owner_id = (select auth.uid())
          or (
            d.deleted_at is null
            and (select private.document_role(d.id)) is not null
          )
        )
    )
  );

create policy compartments_insert
  on public.compartments
  for insert
  to authenticated
  with check ((select private.document_role(document_id)) = 'owner');

create policy compartments_update
  on public.compartments
  for update
  to authenticated
  using ((select private.document_role(document_id)) = 'owner')
  with check ((select private.document_role(document_id)) = 'owner');

create policy compartments_delete
  on public.compartments
  for delete
  to authenticated
  using ((select private.document_role(document_id)) = 'owner');
