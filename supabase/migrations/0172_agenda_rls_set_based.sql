-- 0172: RLS agenda set-based — can_access_agenda_buku(buku_id) per baris diganti
-- keanggotaan himpunan buku yang boleh diakses, dihitung sekali per query.
-- Akar masalah: policy anak (nilai/pertemuan/kehadiran) memanggil
-- can_access_agenda_buku per baris (±0,55ms/baris; agenda_nilai mean 1.157ms,
-- max 8.902ms). Membungkus (SELECT ...) tidak menolong karena argumennya per
-- baris. Inline subquery ke agenda_buku juga tidak aman: RLS SELECT buku tidak
-- punya jalur produktif, guru produktif bisa kehilangan akses.
-- Fungsi baru agenda_buku_ids_akses() tanpa parameter, logika PERSIS
-- can_access_agenda_buku live (superadmin / guru pemilik / wali kelas rombel /
-- pengampu produktif_sub_mapel atau guru jadwal aktif mapel induk), dengan
-- teacher_id & superadmin dihitung sekali. Simulasi read-only: 3,5ms guru /
-- 1,3ms superadmin, selisih ekuivalensi 0 untuk pemilik/wali/superadmin/guru
-- lain/anon.
-- Yang diubah hanya 7 policy: agenda_nilai/pertemuan/kehadiran (ALL+SELECT)
-- dan agenda_buku UPDATE. Policy SELECT/ALL agenda_buku tidak disentuh.
-- Fungsi lama can_access_agenda_buku TIDAK dihapus (masih dipakai
-- agenda_tab_data sekali per panggilan). Kode aplikasi tidak bergantung pada
-- migrasi ini: sebelum dijalankan perilaku sama, hanya RLS lama yang lambat.
-- Aman dijalankan ulang. Terapkan setelah 0171.

create or replace function public.agenda_buku_ids_akses()
returns setof uuid
language sql stable security definer set search_path = public as $$
  with saya as (
    select public.agenda_current_teacher_id() as guru_id,
           public.app_is_superadmin() as superadmin
  )
  select b.id
  from public.agenda_buku b
  cross join saya
  left join public.classes c on c.id = b.kelas_id
  where saya.superadmin
     or b.guru_id = saya.guru_id
     or c.homeroom_teacher_id = saya.guru_id
     -- 0159: pengampu sub mapel / guru jadwal mapel induk kelas ini.
     or exists (
       select 1
       from public.produktif_sub_mapel p
       where p.kelas_id = b.kelas_id
         and p.mapel_id = b.mapel_id
         and (
           p.guru_id = saya.guru_id
           or exists (
             select 1
             from public.class_schedules cs
             where cs.active
               and cs.class_id = p.kelas_id
               and cs.subject_id = p.induk_mapel_id
               and cs.teacher_id = saya.guru_id
           )
         )
     );
$$;
revoke all on function public.agenda_buku_ids_akses() from public;
grant execute on function public.agenda_buku_ids_akses() to anon, authenticated;

alter policy "Agenda users manage scores" on public.agenda_nilai
  using (buku_id in (select public.agenda_buku_ids_akses()))
  with check (buku_id in (select public.agenda_buku_ids_akses()));
alter policy "Agenda users read scores" on public.agenda_nilai
  using (buku_id in (select public.agenda_buku_ids_akses()));

alter policy "Agenda users manage meetings" on public.agenda_pertemuan
  using (buku_id in (select public.agenda_buku_ids_akses()))
  with check (buku_id in (select public.agenda_buku_ids_akses()));
alter policy "Agenda users read meetings" on public.agenda_pertemuan
  using (buku_id in (select public.agenda_buku_ids_akses()));

alter policy "Agenda users manage attendance" on public.agenda_kehadiran
  using (buku_id in (select public.agenda_buku_ids_akses()))
  with check (buku_id in (select public.agenda_buku_ids_akses()));
alter policy "Agenda users read attendance" on public.agenda_kehadiran
  using (buku_id in (select public.agenda_buku_ids_akses()));

alter policy "Agenda users update attendance start" on public.agenda_buku
  using (id in (select public.agenda_buku_ids_akses()))
  with check (id in (select public.agenda_buku_ids_akses()));

-- Verifikasi ekuivalensi per peran (jalankan manual, hasil selisih harus 0).
-- Ulangi untuk tiap peran: guru pemilik buku, wali kelas, guru produktif,
-- guru lain, Superadmin, dan anon. Impersonasi di SQL Editor:
--   begin;
--   set local role authenticated;
--   set local request.jwt.claims = '{"sub":"<uuid-pengguna>","role":"authenticated"}';
--   select count(*) filter (
--            where public.can_access_agenda_buku(b.id)
--                  is distinct from (b.id in (select public.agenda_buku_ids_akses()))
--          ) as selisih
--   from public.agenda_buku b;
--   rollback;
-- Untuk anon: set local role anon; (tanpa claims) lalu query yang sama.
-- Cek policy sesudah migrasi:
--   select tablename, policyname, cmd, qual, with_check from pg_policies
--   where schemaname = 'public' and tablename like 'agenda%'
--   order by tablename, policyname;
--
-- Rollback (kembalikan 7 policy ke fungsi per baris, lalu boleh drop fungsi):
--   alter policy "Agenda users manage scores" on public.agenda_nilai
--     using (public.can_access_agenda_buku(buku_id))
--     with check (public.can_access_agenda_buku(buku_id));
--   alter policy "Agenda users read scores" on public.agenda_nilai
--     using (public.can_access_agenda_buku(buku_id));
--   alter policy "Agenda users manage meetings" on public.agenda_pertemuan
--     using (public.can_access_agenda_buku(buku_id))
--     with check (public.can_access_agenda_buku(buku_id));
--   alter policy "Agenda users read meetings" on public.agenda_pertemuan
--     using (public.can_access_agenda_buku(buku_id));
--   alter policy "Agenda users manage attendance" on public.agenda_kehadiran
--     using (public.can_access_agenda_buku(buku_id))
--     with check (public.can_access_agenda_buku(buku_id));
--   alter policy "Agenda users read attendance" on public.agenda_kehadiran
--     using (public.can_access_agenda_buku(buku_id));
--   alter policy "Agenda users update attendance start" on public.agenda_buku
--     using (public.can_access_agenda_buku(id))
--     with check (public.can_access_agenda_buku(id));
--   drop function if exists public.agenda_buku_ids_akses();
