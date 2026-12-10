-- Fichiers joints à un document. Le chemin commence par l'identifiant du document.

insert into storage.buckets (id, name, public, file_size_limit)
values ('document-files', 'document-files', false, 10485760)
on conflict (id) do nothing;

create policy document_files_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'document-files'
    and exists (
      select 1
      from public.documents as document
      where document.id = ((storage.foldername(name))[1])::uuid
        and (
          document.owner_id = (select auth.uid())
          or (
            document.deleted_at is null
            and (select private.document_role(document.id)) is not null
          )
        )
    )
  );

create policy document_files_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'document-files'
    and (select private.can_write_document(((storage.foldername(name))[1])::uuid))
  );

create policy document_files_delete
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'document-files'
    and (select private.can_write_document(((storage.foldername(name))[1])::uuid))
  );
