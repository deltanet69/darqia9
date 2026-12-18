-- 0177: Nilai ujian lisan IV. Kelompok Muatan Lokal SMP di tabel raport_mulok.
-- Struktur rapor SMP (keputusan user 18 Des 2026): III. Muatan Unggulan
-- (Unggul Bahasa, ICT, Tahfidz) nilai mapel Agenda; IV. Kelompok Muatan Lokal
-- (Ubudiyah, Tahsin Al-Qur'an, Tahfidz Al-Qur'an, Unggul Office, Unggul
-- Bahasa) nilai ujian lisan manual terpisah per siswa, diisi di Leger SMP.
-- Manual kosong = IV ikut nilai Agenda subjek yang sama (di kode aplikasi).
-- Tabel raport_mulok (0131, Mulok SMK) dipakai ulang: kunci
-- (student_id, tahun_ajaran, semester, mulok) dan RLS-nya sudah persis pola
-- yang dibutuhkan (baca staf; tulis hanya Superadmin atau wali kelas rombel
-- siswa tersebut). Yang kurang hanya check constraint nama item: daftar SMK
-- lama ditambah 5 item IV SMP ("Unggul Bahasa" sudah ada, dipakai bersama;
-- siswa SMP/SMK berbeda jadi tidak tabrakan).
-- Sebelum migrasi ini dijalankan, rapor/leger SMP tetap tampil dengan IV
-- ikut nilai Agenda; simpan nilai lisan item baru ditolak database dan
-- aplikasi menampilkan pesan agar migrasi ini dijalankan.
-- Aman dijalankan ulang.

alter table public.raport_mulok
  drop constraint if exists raport_mulok_mulok_check;

alter table public.raport_mulok
  add constraint raport_mulok_mulok_check check (mulok in (
    -- IV Muatan Lokal SMK (0131, tidak berubah)
    'Tahsin Qur''an', 'Tahfidz Qur''an', 'Unggul Bahasa', 'Praktik Ibadah',
    -- IV Kelompok Muatan Lokal SMP (ujian lisan)
    'Ubudiyah', 'Tahsin Al-Qur''an', 'Tahfidz Al-Qur''an', 'Unggul Office'
  ));
