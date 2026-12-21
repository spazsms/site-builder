-- GIF, video and PDF uploads (v2, step 7). The edge function checks a file's bytes before it reaches
-- `assets`; the bucket and the table are the second wall.
alter table public.assets drop constraint assets_kind_check;
alter table public.assets
  add constraint assets_kind_check check (kind in ('model', 'image', 'gif', 'video', 'pdf'));

update storage.buckets
set allowed_mime_types = array[
  'model/gltf-binary', 'image/png', 'image/jpeg', 'image/webp', 'image/svg+xml',
  'image/gif', 'video/mp4', 'video/webm', 'application/pdf'
]
where id = 'assets';
