-- 0100_absensi_realtime_rls.sql
-- Absensi realtime Admin Portal:
-- 1) Tabel attendance masuk publikasi Realtime Supabase agar tap RFID baru
--    langsung tampil di halaman Absensi Siswa tanpa refresh.
-- 2) Kebijakan baca/tulis untuk staf (is_staff) pada attendance & rfid_cards
--    agar klien Admin Portal bisa membaca data asli dan menyimpan koreksi
--    manual. Aman dijalankan ulang (idempotent).

-- 1) Realtime
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'attendance'
  ) then
    alter publication supabase_realtime add table public.attendance;
  end if;
end $$;

-- 2) RLS staf: attendance
alter table public.attendance enable row level security;
drop policy if exists "attendance staff baca" on public.attendance;
create policy "attendance staff baca" on public.attendance
  for select to authenticated using (public.is_staff());
drop policy if exists "attendance staff kelola" on public.attendance;
create policy "attendance staff kelola" on public.attendance
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- 3) RLS staf: rfid_cards (baca untuk menampilkan UID kartu di log presensi)
alter table public.rfid_cards enable row level security;
drop policy if exists "rfid_cards staff baca" on public.rfid_cards;
create policy "rfid_cards staff baca" on public.rfid_cards
  for select to authenticated using (public.is_staff());
