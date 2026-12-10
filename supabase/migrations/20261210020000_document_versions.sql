-- Instantanés du texte, pris à l'enregistrement quand le précédent a plus de deux minutes.

create table public.document_versions (
  id uuid primary key default private.uuid_v7(),
  document_id uuid not null references public.documents (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body jsonb not null,
  created_at timestamptz not null default pg_catalog.now()
);

create index document_versions_document_idx
  on public.document_versions (document_id, created_at desc);

revoke all on table public.document_versions from public, anon, authenticated;
grant select on table public.document_versions to authenticated;
grant select, insert, update, delete on table public.document_versions to service_role;

alter table public.document_versions enable row level security;
alter table public.document_versions replica identity full;

create policy document_versions_select
  on public.document_versions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.documents as d
      where d.id = document_versions.document_id
        and (
          d.owner_id = (select auth.uid())
          or (
            d.deleted_at is null
            and (select private.document_role(d.id)) is not null
          )
        )
    )
  );

create function public.record_document_version(
  target_document uuid,
  payload jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  last_at timestamptz;
  last_body jsonb;
begin
  if not (select private.can_write_document(target_document)) then
    raise exception 'not_writer';
  end if;
  if payload is null or payload ->> 'type' is distinct from 'doc' then
    raise exception 'invalid_body';
  end if;

  select created_at, body
    into last_at, last_body
  from public.document_versions
  where document_id = target_document
  order by created_at desc
  limit 1;

  if last_body is not distinct from payload then
    return;
  end if;
  if last_at is not null and last_at > pg_catalog.now() - interval '2 minutes' then
    return;
  end if;

  insert into public.document_versions (document_id, author_id, body)
  values (target_document, auth.uid(), payload);

  delete from public.document_versions
  where id in (
    select id
    from public.document_versions
    where document_id = target_document
    order by created_at desc
    offset 50
  );
end;
$$;

revoke all on function public.record_document_version(uuid, jsonb) from public;
grant execute on function public.record_document_version(uuid, jsonb) to authenticated;
