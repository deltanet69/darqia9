-- Ambang jam presensi GLOBAL (tidak terikat SMP/SMK), terpisah siswa & guru:
-- tap <= tepat_max = tepat_waktu; tepat_max < tap <= toleransi_max =
-- terlambat; tap > toleransi_max = alpa. Dibaca endpoint tap, TV Absensi
-- siswa/guru, dan grafik Admin Portal — satu sumber: absensi_pengaturan.
-- Jalankan setelah 0101/0102.

alter table public.absensi_pengaturan
  add column if not exists siswa_tepat_max text not null default '06:45',
  add column if not exists siswa_toleransi_max text not null default '07:00',
  add column if not exists guru_tepat_max text not null default '06:45',
  add column if not exists guru_toleransi_max text not null default '07:00';
