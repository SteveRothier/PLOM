-- Le document est une seule page TipTap. Les compartiments restent en base,
-- mais l'éditeur n'écrit plus dedans : ils sont repris une fois dans documents.body.

alter table public.documents
  add column body jsonb not null default '{"type":"doc","content":[{"type":"paragraph"}]}'::jsonb;

create table public.document_ops (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  bytes bytea not null,
  created_at timestamptz not null default pg_catalog.now()
);

create index document_ops_document_idx
  on public.document_ops (document_id, id);

create trigger document_ops_stamp_author
  before insert on public.document_ops
  for each row
  execute function private.stamp_op_author();

revoke all on table public.document_ops from public, anon, authenticated;
grant select, insert on table public.document_ops to authenticated;
grant select, insert, update, delete on table public.document_ops to service_role;

alter table public.document_ops enable row level security;
alter table public.document_ops replica identity full;

create policy document_ops_select
  on public.document_ops
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.documents as d
      where d.id = document_ops.document_id
        and (
          d.owner_id = (select auth.uid())
          or (
            d.deleted_at is null
            and (select private.document_role(d.id)) is not null
          )
        )
    )
  );

create policy document_ops_insert
  on public.document_ops
  for insert
  to authenticated
  with check (
    author_id = (select auth.uid())
    and (select private.can_write_document(document_id))
  );

create function public.ensure_document_seed(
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

  perform 1
  from public.documents
  where id = target_document
  for update;

  if not exists (
    select 1
    from public.document_ops
    where document_id = target_document
  ) then
    insert into public.document_ops (document_id, author_id, bytes)
    values (
      target_document,
      auth.uid(),
      decode(payload, 'base64')
    );
  end if;
end;
$$;

revoke all on function public.ensure_document_seed(uuid, text) from public;
grant execute on function public.ensure_document_seed(uuid, text) to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.document_ops;
exception
  when duplicate_object then null;
end $$;
