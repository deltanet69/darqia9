-- 0195: Berkas bukti serah terima cut-off keuangan (30 Des 2026).
-- Sebelumnya bukti serah hanya checkbox boolean (keuangan_cutoff.bukti)
-- tanpa berkas apa pun. Migrasi ini menambah path berkas + bucket privat
-- keuangan-bukti khusus staf. Idempoten, aman dijalankan ulang.

alter table public.keuangan_cutoff
  add column if not exists bukti_path text,
  add column if not exists bukti_nama text,
  add column if not exists bukti_pada timestamptz;

comment on column public.keuangan_cutoff.bukti_path is
  'Path berkas bukti serah terima di bucket privat keuangan-bukti (<id cut-off>/<waktu>-<nama>). Null = belum ada berkas.';
comment on column public.keuangan_cutoff.bukti_nama is
  'Nama berkas bukti serah terima seperti diunggah petugas.';
comment on column public.keuangan_cutoff.bukti_pada is
  'Waktu berkas bukti serah terima diunggah.';

-- Bucket privat, maks 10 MB per berkas (foto dikompres di browser dulu).
insert into storage.buckets (id, name, public, file_size_limit)
values ('keuangan-bukti', 'keuangan-bukti', false, 10485760)
on conflict (id) do nothing;

-- Hanya staf login yang boleh unggah, baca, ganti, dan hapus bukti serah.
drop policy if exists "Staf mengunggah bukti serah keuangan" on storage.objects;
create policy "Staf mengunggah bukti serah keuangan"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'keuangan-bukti' and public.is_staff());

drop policy if exists "Staf membaca bukti serah keuangan" on storage.objects;
create policy "Staf membaca bukti serah keuangan"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'keuangan-bukti' and public.is_staff());

drop policy if exists "Staf mengganti bukti serah keuangan" on storage.objects;
create policy "Staf mengganti bukti serah keuangan"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'keuangan-bukti' and public.is_staff())
  with check (bucket_id = 'keuangan-bukti' and public.is_staff());

drop policy if exists "Staf menghapus bukti serah keuangan" on storage.objects;
create policy "Staf menghapus bukti serah keuangan"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'keuangan-bukti' and public.is_staff());

notify pgrst, 'reload schema';

-- Verifikasi: 3 kolom baru + bucket + 4 policy.
select column_name from information_schema.columns
where table_schema = 'public' and table_name = 'keuangan_cutoff'
  and column_name in ('bukti_path', 'bukti_nama', 'bukti_pada')
order by column_name;

select id, public, file_size_limit from storage.buckets where id = 'keuangan-bukti';

select policyname, cmd, roles
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and policyname like '%bukti serah keuangan%'
order by policyname;
