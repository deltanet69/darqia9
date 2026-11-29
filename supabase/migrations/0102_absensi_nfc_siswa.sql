-- Penyesuaian model NFC (30 Nov 2026): switch on/off NFC hanya untuk SISWA;
-- NFC guru otomatis aktif (digerbang geofence Gedung BLK, radius 5-10 m).
-- Jalankan SETELAH 0101 bila 0101 sudah terlanjur dijalankan.
-- (Untuk pemasangan baru, 0101 versi terbaru sudah memuat kolom ini.)

alter table public.absensi_pengaturan
  add column if not exists nfc_siswa_aktif boolean not null default false;

-- Radius NFC guru dipersempit ke 5-10 meter sesuai kebijakan Gedung BLK:
-- nilai lama 20 (bawaan versi awal) diturunkan ke 10.
update public.absensi_pengaturan
set radius_m = 10
where id = 1 and radius_m > 10;
