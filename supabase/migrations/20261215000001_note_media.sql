-- The pictures of NoneNote's notes (photos and images; drawings are kept as lines in note_records), in a
-- private Storage bucket of the same Supabase project. Each user's files sit under a folder named after
-- their user id (<user id>/<media id>.webp), and only they reach it. Files are shrunk on the phone first
-- (longest side 1600 px), so 10 MB is far more than one needs. Safe to run again.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('note-media', 'note-media', false, 10485760, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- The app's own session reads, adds, replaces and deletes the files in its folder. A token of another app
-- (a Claude connector, with a client_id) could at most read them, and in this project NoneFit's restrictive
-- rule on storage.objects ("fotos: nada para outros apps") keeps such tokens out of every bucket.
drop policy if exists "note media: read own" on storage.objects;
create policy "note media: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'note-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "note media: add own" on storage.objects;
create policy "note media: add own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'note-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and ((select auth.jwt()) ->> 'client_id') is null
  );

drop policy if exists "note media: replace own" on storage.objects;
create policy "note media: replace own" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'note-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and ((select auth.jwt()) ->> 'client_id') is null
  )
  with check (
    bucket_id = 'note-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and ((select auth.jwt()) ->> 'client_id') is null
  );

drop policy if exists "note media: delete own" on storage.objects;
create policy "note media: delete own" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'note-media'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and ((select auth.jwt()) ->> 'client_id') is null
  );
