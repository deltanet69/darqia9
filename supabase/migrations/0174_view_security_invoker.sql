-- 0174: tutup 5 view CRITICAL dari Security Advisor (Security Definer View).
--
-- Keadaan sebelum: kelima view milik postgres tanpa security_invoker dan
-- anon punya SELECT, jadi siapa pun dengan anon key (ada di JS website)
-- bisa membaca lewat API publik melewati RLS tabel di bawahnya:
--   cbt_penugasan_v  -> access_token semua penugasan ujian siswa
--   cbt_ujian_v      -> kode ujian semua ujian
--   cbt_jawaban_v    -> skor jawaban per penugasan
--   cbt_pelanggaran_v-> daftar pelanggaran
--   keuangan_rekap   -> NIS + total pembayaran per siswa
--
-- Perbaikan:
-- 1. security_invoker = true: view tunduk RLS + hak pemanggilnya.
--    Tabel di bawahnya sudah staff-only (is_staff()).
-- 2. View CBT tidak dipakai langsung oleh aplikasi (hanya di dalam RPC
--    security definer, yang tidak terpengaruh revoke ini), jadi SELECT
--    dicabut dari anon DAN authenticated.
-- 3. keuangan_rekap dipakai halaman Keuangan staf (authenticated), jadi
--    authenticated tetap boleh; anon dicabut. Staf lolos RLS tabel
--    keuangan, akun authenticated non-staf dapat 0 baris.
-- service_role (server) tidak terpengaruh.

alter view public.cbt_jawaban_v     set (security_invoker = true);
alter view public.cbt_pelanggaran_v set (security_invoker = true);
alter view public.cbt_penugasan_v   set (security_invoker = true);
alter view public.cbt_ujian_v       set (security_invoker = true);
alter view public.keuangan_rekap    set (security_invoker = true);

revoke select on public.cbt_jawaban_v     from anon, authenticated;
revoke select on public.cbt_pelanggaran_v from anon, authenticated;
revoke select on public.cbt_penugasan_v   from anon, authenticated;
revoke select on public.cbt_ujian_v       from anon, authenticated;
revoke select on public.keuangan_rekap    from anon;
