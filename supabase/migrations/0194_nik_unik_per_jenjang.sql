-- 0194_nik_unik_per_jenjang.sql
-- Lanjutan 0193 (SPMB lanjutan internal SMP -> SMK): NIK unik PER JENJANG,
-- bukan global. 0193 sudah melepas unik global NISN, tetapi constraint unik
-- global NIK (students_nik_key) masih ada — akibatnya Catat Ulang
-- (Perbaikan Lanjutan) di Langkah 5 selalu gagal membuat record Calon SMK
-- karena NIK anak sama dengan NIK di record SMP-nya (satu orang, dua
-- enrollment memang membawa NIK yang sama). Terverifikasi live 28 Des 2026:
-- insert record SMK ber-NIK sama ditolak students_nik_key, tanpa NIK lolos.
-- Idempotent: aman dijalankan ulang. TIDAK mengubah/memindahkan data siswa
-- atau keuangan apa pun — sesudah file ini jalan, perbaikan anak lanjutan
-- dilakukan dari app (Langkah 5: pilih kode spmb1 -> centang -> Catat Ulang).
-- Bila ada NIK duplikat DI DALAM satu jenjang, constraint global TIDAK
-- dilepas dan index per jenjang dilewati dengan notice (data tidak
-- disentuh; bersihkan duplikatnya dulu, lalu jalankan ulang file ini).

do $$
declare
  duplikat integer;
begin
  select count(*) into duplikat
  from (
    select grade, nik
    from public.students
    where nik is not null and btrim(nik) <> ''
    group by grade, nik
    having count(*) > 1
  ) d;
  if duplikat = 0 then
    alter table public.students
      drop constraint if exists students_nik_key;
    create unique index if not exists students_grade_nik_unique
      on public.students (grade, nik)
      where nik is not null and btrim(nik) <> '';
    raise notice '0194: index unik NIK per jenjang aktif (students_grade_nik_unique), unik global NIK dilepas.';
  else
    raise notice '0194: % kelompok NIK duplikat di dalam satu jenjang — unik global NIK TIDAK dilepas, index per jenjang DILEWATI. Bersihkan duplikatnya, lalu jalankan ulang 0194.', duplikat;
  end if;
end $$;

notify pgrst, 'reload schema';
