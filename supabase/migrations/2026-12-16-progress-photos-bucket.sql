-- Private bucket for progress photos. Additive and safe to run twice; touches no existing table.
-- The app has no Supabase Auth (anon key, single owner), so auth.uid() cannot scope access.
-- Photos are therefore encrypted on the device before upload: the bucket only ever holds ciphertext.
-- The policies limit the anon role to this bucket and to the owner's folder.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['application/octet-stream'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "progress photos read" on storage.objects;
create policy "progress photos read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = 'primary');

drop policy if exists "progress photos insert" on storage.objects;
create policy "progress photos insert" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = 'primary');

drop policy if exists "progress photos delete" on storage.objects;
create policy "progress photos delete" on storage.objects
  for delete to anon, authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = 'primary');
