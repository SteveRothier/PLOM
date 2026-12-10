-- Commentaires accrochés à un passage. Le surlignage vit dans le document ;
-- la citation reste ici si le passage est effacé.

create table public.comments (
  id uuid primary key default private.uuid_v7(),
  document_id uuid not null references public.documents (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  quote text not null default '',
  resolved_at timestamptz,
  created_at timestamptz not null default pg_catalog.now(),
  constraint comments_body_not_blank check (char_length(btrim(body)) > 0),
  constraint comments_body_length check (char_length(body) <= 4000),
  constraint comments_quote_length check (char_length(quote) <= 2000)
);

create index comments_document_idx
  on public.comments (document_id, created_at);

create function private.guard_comment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  parent_document uuid;
  parent_parent uuid;
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or new.document_id is distinct from old.document_id
       or new.parent_id is distinct from old.parent_id
       or new.author_id is distinct from old.author_id
       or new.body is distinct from old.body
       or new.quote is distinct from old.quote
       or new.created_at is distinct from old.created_at then
      raise exception 'comment_immutable';
    end if;
    return new;
  end if;

  if new.parent_id is null then
    return new;
  end if;

  select document_id, parent_id
    into parent_document, parent_parent
  from public.comments
  where id = new.parent_id;

  if parent_document is null or parent_document is distinct from new.document_id then
    raise exception 'comment_parent_mismatch';
  end if;
  if parent_parent is not null then
    raise exception 'comment_reply_depth';
  end if;
  return new;
end;
$$;

revoke all on function private.guard_comment() from public;
grant execute on function private.guard_comment() to authenticated;

create trigger comments_guard
  before insert or update on public.comments
  for each row
  execute function private.guard_comment();

revoke all on table public.comments from public, anon, authenticated;
grant select, insert, update, delete on table public.comments to authenticated;
grant select, insert, update, delete on table public.comments to service_role;

alter table public.comments enable row level security;
alter table public.comments replica identity full;

create policy comments_select
  on public.comments
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.documents as d
      where d.id = comments.document_id
        and (
          d.owner_id = (select auth.uid())
          or (
            d.deleted_at is null
            and (select private.document_role(d.id)) is not null
          )
        )
    )
  );

create policy comments_insert
  on public.comments
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1
      from public.documents as d
      where d.id = comments.document_id
        and (
          d.owner_id = (select auth.uid())
          or (
            d.deleted_at is null
            and (select private.document_role(d.id)) is not null
          )
        )
    )
  );

create policy comments_update
  on public.comments
  for update
  to authenticated
  using ((select private.can_write_document(document_id)))
  with check ((select private.can_write_document(document_id)));

create policy comments_delete
  on public.comments
  for delete
  to authenticated
  using (
    author_id = (select auth.uid())
    or (select private.document_role(document_id)) = 'owner'
  );

do $$
begin
  alter publication supabase_realtime add table public.comments;
exception
  when duplicate_object then null;
end $$;
