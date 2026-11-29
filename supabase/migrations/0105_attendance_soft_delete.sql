-- Soft delete data presensi untuk kebutuhan pengujian/pengembangan:
-- baris attendance tidak dihapus permanen, hanya ditandai deleted_at.
-- Semua pembaca (Admin Portal, TV siswa/guru, Portal Ortu, endpoint tap)
-- mengabaikan baris bertanda ini; admin bisa memulihkannya dari Log
-- Presensi (Sampah Uji). Jalankan setelah 0100.

alter table public.attendance
  add column if not exists deleted_at timestamptz;
