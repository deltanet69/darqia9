-- 0176: Pengaturan Rapor & Leger (Sistem Apps) — satu sumber terintegrasi.
-- 1) KKM + nilai minimum/maksimum per rombel per tahun ajaran + semester:
--    kkm_kelas (0170) diperluas kolom nilai_min + nilai_maks. Nilai minimum/
--    maksimum adalah rentang katrol nilai rapor rombel itu; null = ikut
--    bawaan ketentuan tingkat-semester (angka yang selama ini tetap di kode
--    raportSmp.ts/raportSmk.ts). kkm kini boleh null agar rombel bisa hanya
--    diset rentangnya (atau hanya KKM-nya) tanpa mengunci yang lain.
--    RLS lama tetap: baca staf, tulis Superadmin atau wali rombel itu.
--    Reset di halaman pengaturan = hapus baris (semua kembali bawaan);
--    Reset KKM di Agenda hanya mengosongkan kkm, rentang tetap.
-- 2) Tanggal terbit rapor & leger per jenjang + tahun ajaran + semester
--    (mengikuti dinas; SMP/SMK bisa beda): tabel raport_pengaturan.
--    Baca staf, tulis hanya Superadmin.
-- Sebelum migrasi ini dijalankan, aplikasi tetap jalan persis seperti
-- sekarang: angka bawaan tingkat, tanggal terbit kosong/"-".
-- Aman dijalankan ulang.

-- ---- 1) Nilai minimum/maksimum per rombel ----
alter table public.kkm_kelas
  add column if not exists nilai_min smallint check (nilai_min between 0 and 100),
  add column if not exists nilai_maks smallint check (nilai_maks between 0 and 100);

alter table public.kkm_kelas alter column kkm drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'kkm_kelas_rentang_sah' and conrelid = 'public.kkm_kelas'::regclass
  ) then
    alter table public.kkm_kelas
      add constraint kkm_kelas_rentang_sah
      check (nilai_min is null or nilai_maks is null or nilai_min < nilai_maks);
  end if;
end $$;

-- ---- 2) Tanggal terbit rapor & leger per jenjang ----
create table if not exists public.raport_pengaturan (
  jenjang text not null check (jenjang in ('SMP', 'SMK')),
  tahun_ajaran text not null,
  semester smallint not null check (semester in (1, 2)),
  tanggal_rapor date,
  tanggal_leger date,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (jenjang, tahun_ajaran, semester)
);

alter table public.raport_pengaturan enable row level security;
revoke all on table public.raport_pengaturan from public, anon;
grant select, insert, update, delete on table public.raport_pengaturan to authenticated;

drop policy if exists raport_pengaturan_baca on public.raport_pengaturan;
create policy raport_pengaturan_baca on public.raport_pengaturan
  for select to authenticated using (public.is_staff());

drop policy if exists raport_pengaturan_tambah on public.raport_pengaturan;
create policy raport_pengaturan_tambah on public.raport_pengaturan
  for insert to authenticated with check (public.app_is_superadmin());

drop policy if exists raport_pengaturan_ubah on public.raport_pengaturan;
create policy raport_pengaturan_ubah on public.raport_pengaturan
  for update to authenticated
  using (public.app_is_superadmin())
  with check (public.app_is_superadmin());

drop policy if exists raport_pengaturan_hapus on public.raport_pengaturan;
create policy raport_pengaturan_hapus on public.raport_pengaturan
  for delete to authenticated using (public.app_is_superadmin());

notify pgrst, 'reload schema';

-- Cek sesudah jalan: buka Sistem Apps > Pengaturan Rapor & Leger — banner
-- migrasi hilang; isi tanggal terbit lalu buka Raport Siswa (kertas rapor
-- menampilkan "Tanggal : <tanggal>") dan Cetak Leger ("Bekasi, <tanggal>");
-- ubah KKM/min/maks satu rombel lalu cek Leger rombel itu ikut berubah.
