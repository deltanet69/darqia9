-- Perbaikan: constraint attendance_source_check menolak sumber 'nfc'
-- (terbukti dari uji tap NFC: insert gagal check constraint). Lebarkan
-- daftar sumber yang sah agar tap NFC guru/siswa bisa tersimpan.
-- Aman dijalankan kapan saja.

alter table public.attendance drop constraint if exists attendance_source_check;
alter table public.attendance add constraint attendance_source_check
  check (source in ('rfid', 'manual', 'nfc', 'gerbang', 'import', 'aplikasi'));
