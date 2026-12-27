-- 0193_spmb_lanjutan_smp_smk.sql
-- SPMB lanjutan internal antar jenjang (mis. siswa aktif SMP IT BCA lanjut
-- ke SMK IT Attaqwa 9): satu orang, dua enrollment terpisah tertaut.
-- Record jenjang asal tidak diubah; jenjang tujuan dibuatkan record Calon
-- Siswa baru (app, endpoint penempatan) yang menunjuk record asal lewat
-- students.siswa_asal_id. Konfirmasi admin tersimpan di pendaftaran.
-- Idempotent: aman dijalankan ulang. TIDAK mengubah/memindahkan data siswa
-- atau keuangan apa pun — perbaikan dua pendaftar yang terlanjur tertaut ke
-- record SMP dilakukan dari app (Langkah 5: centang -> Catat Ulang) sesudah
-- deploy, dengan guard belum ada kode/pembayaran jenjang tujuan.

-- 1) Tautan enrollment tujuan -> enrollment asal (orang yang sama).
alter table public.students
  add column if not exists siswa_asal_id uuid references public.students(id) on delete set null;

create index if not exists students_siswa_asal_id_idx
  on public.students (siswa_asal_id)
  where siswa_asal_id is not null;

-- 2) Keputusan konfirmasi admin di pendaftaran SPMB.
--    'tertaut' = orang yang sama dengan lanjutan_student_id;
--    'bukan'   = bukan orang yang sama (NISN dobel antar jenjang disengaja,
--                tetap terbaca TU). Null = belum dikonfirmasi.
alter table public.spmb_registrations
  add column if not exists lanjutan_student_id uuid references public.students(id) on delete set null,
  add column if not exists lanjutan_status text,
  add column if not exists lanjutan_dicatat_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'spmb_registrations_lanjutan_status_check'
      and conrelid = 'public.spmb_registrations'::regclass
  ) then
    alter table public.spmb_registrations
      add constraint spmb_registrations_lanjutan_status_check
      check (lanjutan_status is null or lanjutan_status in ('tertaut', 'bukan'));
  end if;
end $$;

-- 3) NIS unik per jenjang (sudah dari 0012; ditegaskan ulang, no-op bila ada).
create unique index if not exists students_grade_nis_unique
  on public.students (grade, nis)
  where nis is not null;

-- 4) NISN unik PER JENJANG, bukan global: anak lanjutan membawa NISN yang
--    sama ke enrollment jenjang tujuan. Constraint global lama (bila ada)
--    dilepas; index per jenjang hanya dibuat bila tidak ada duplikat NISN
--    di dalam satu jenjang — bila ada, dilewati dengan notice (data tidak
--    disentuh, bersihkan duplikatnya dulu lalu jalankan ulang file ini).
alter table public.students
  drop constraint if exists students_nisn_key;

do $$
declare
  duplikat integer;
begin
  select count(*) into duplikat
  from (
    select grade, nisn
    from public.students
    where nisn is not null and btrim(nisn) <> ''
    group by grade, nisn
    having count(*) > 1
  ) d;
  if duplikat = 0 then
    create unique index if not exists students_grade_nisn_unique
      on public.students (grade, nisn)
      where nisn is not null and btrim(nisn) <> '';
    raise notice '0193: index unik NISN per jenjang aktif (students_grade_nisn_unique).';
  else
    raise notice '0193: % kelompok NISN duplikat di dalam satu jenjang — index NISN per jenjang DILEWATI. Bersihkan duplikatnya, lalu jalankan ulang 0193.', duplikat;
  end if;
end $$;

notify pgrst, 'reload schema';
