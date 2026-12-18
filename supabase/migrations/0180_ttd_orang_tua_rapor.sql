-- 0180: Pilihan TTD Orang Tua di rapor per siswa.
-- Keputusan user 18 Des 2026 (preview disetujui): default Ayah; bila ayah
-- sudah meninggal / tidak bisa tanda tangan, admin mengganti ke Ibu atau
-- Wali dari listing rapor. Pilihan tersimpan per siswa (ikut siswa lintas
-- semester & tahun ajaran), nama tercetak dari master siswa
-- (father_name / mother_name / guardian_name).
-- Yang mengganti dari aplikasi: Superadmin + Admin TU (jalur update
-- students yang sama dengan Ubah Status siswa, RLS students tidak diubah).
-- Sebelum migrasi ini dijalankan, dropdown di listing rapor tetap bisa
-- diganti untuk cetak sesi itu saja dan UI memberi tahu belum tersimpan
-- permanen. Sesudah migrasi, pilihan tersimpan beneran.
-- Aman dijalankan ulang. Jalankan sesudah 0176-0179.

alter table public.students
  add column if not exists raport_ttd_orang_tua text not null default 'ayah';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'students_raport_ttd_orang_tua_check'
      and conrelid = 'public.students'::regclass
  ) then
    alter table public.students
      add constraint students_raport_ttd_orang_tua_check
      check (raport_ttd_orang_tua in ('ayah', 'ibu', 'wali'));
  end if;
end $$;

comment on column public.students.raport_ttd_orang_tua is
  'Pilihan penanda tangan Orang Tua/Wali di rapor: ayah (default) | ibu | wali. Diatur admin dari listing rapor (0180).';

notify pgrst, 'reload schema';

-- Cek sesudah jalan: buka Raport Siswa, ganti TTD Orang Tua satu siswa ke
-- Ibu, muat ulang halaman — pilihan tetap Ibu dan nama ibu yang tercetak
-- di pratinjau rapor + Cetak Masal.
