-- Migrasi 0098 — Setup Absensi (Sistem Apps)
-- absensi_settings: pembagian halaman absensi per jenjang (satu baris per jenjang).
-- config jsonb per tingkat (VII/VIII/IX untuk SMP, X/XI/XII untuk SMK):
--   { "VII": { "a": 3, "b": 3 }, "VIII": { "a": 4, "b": 3 }, ... }
-- Halaman A memuat a kelas pertama tingkat itu, Halaman B memuat b kelas berikutnya.
-- Ditulis oleh Sistem Apps > Setup Absensi, dibaca oleh halaman Absensi Siswa
-- (Rekap per Kelas) lewat composable useAbsensiSettings — satu sumber,
-- satu query select config per jenjang (di-cache antarhalaman).
-- Pola mengikuti jadwal_settings (migrasi 0020).
-- Prasyarat: migrasi 0018 sudah jalan (fungsi public.is_staff()).

create table if not exists public.absensi_settings (
  jenjang text primary key check (jenjang in ('SMP', 'SMK')),
  config jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.absensi_settings enable row level security;

drop policy if exists "absensi_settings staff" on public.absensi_settings;
create policy "absensi_settings staff" on public.absensi_settings
  for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
