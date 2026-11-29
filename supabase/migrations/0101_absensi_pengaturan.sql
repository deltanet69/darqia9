-- Pengaturan global Absensi: on/off fitur, absensi NFC guru (smartphone),
-- dan titik geolokasi + radius geofence. Satu baris (id = 1).
-- Model NFC: switch hanya untuk NFC SISWA; NFC guru otomatis aktif
-- (digerbang geofence Gedung BLK, radius 5-10 meter).
-- Dijalankan manual di Supabase SQL Editor.

create table if not exists public.absensi_pengaturan (
  id integer primary key default 1 check (id = 1),
  fitur_aktif boolean not null default true,
  nfc_siswa_aktif boolean not null default false,
  lokasi_label text not null default 'Gedung BLK',
  lokasi_lat double precision,
  lokasi_lng double precision,
  radius_m integer not null default 10,
  siswa_tepat_max text not null default '06:45',
  siswa_toleransi_max text not null default '07:00',
  guru_tepat_max text not null default '06:45',
  guru_toleransi_max text not null default '07:00',
  updated_at timestamptz not null default now()
);

insert into public.absensi_pengaturan (id) values (1)
on conflict (id) do nothing;

alter table public.absensi_pengaturan enable row level security;

drop policy if exists "absensi_pengaturan staff" on public.absensi_pengaturan;
create policy "absensi_pengaturan staff"
  on public.absensi_pengaturan
  for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());
