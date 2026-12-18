-- 0178: Pilihan mapel Ujian Praktik per rombel (SMP + SMK).
-- Keputusan user 18 Des 2026, simple: input dari leger — pilih mapel
-- praktik rombel itu, lalu set nilai per siswa di kolom Ujian Praktik.
-- Label tampil "Ujian Praktik (<Mapel>)" di rapor, leger, dan cetak leger;
-- belum dipilih label polos "Ujian Praktik" dan nilai tetap bisa diisi.
-- Satu slot per rombel + tahun ajaran + semester (urutan = 1). Kolom urutan
-- disiapkan di kedua tabel supaya kelak bisa tambah praktik ke-2 tanpa
-- migrasi ulang; UI sekarang tetap satu.
-- Nilai praktiknya sendiri tetap di raport_ujian_praktik (0128, tidak
-- berubah selain kolom urutan). Baca staf; tulis hanya Superadmin atau
-- wali rombel itu (pola kkm_kelas 0170 / raport_mulok 0131).
-- Sebelum migrasi ini dijalankan, rapor/leger tampil label polos, pemilih
-- mapel di leger nonaktif dengan pesan menyebut migrasi ini, dan isi nilai
-- Ujian Praktik tetap jalan seperti semula.
-- Aman dijalankan ulang.

create table if not exists public.raport_ujian_praktik_mapel (
  kelas_id uuid not null references public.classes(id) on delete cascade,
  tahun_ajaran text not null,
  semester smallint not null check (semester in (1, 2)),
  urutan smallint not null default 1 check (urutan >= 1),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (kelas_id, tahun_ajaran, semester, urutan)
);

-- Jalan ke praktik ke-2 kelak: kolom urutan di tabel nilai (0128).
-- Kunci unik lama (siswa + tahun ajaran + semester) tidak diubah di sini.
alter table public.raport_ujian_praktik
  add column if not exists urutan smallint not null default 1;

create or replace function public.ujian_praktik_mapel_boleh_tulis(p_kelas_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_is_superadmin()
    or exists (
      select 1
      from public.classes c
      join public.teachers t on t.id = c.homeroom_teacher_id
      where c.id = p_kelas_id and t.user_id = (select auth.uid())
    )
$$;
revoke all on function public.ujian_praktik_mapel_boleh_tulis(uuid) from public, anon;
grant execute on function public.ujian_praktik_mapel_boleh_tulis(uuid) to authenticated;

alter table public.raport_ujian_praktik_mapel enable row level security;
revoke all on table public.raport_ujian_praktik_mapel from public, anon;
grant select, insert, update, delete on table public.raport_ujian_praktik_mapel to authenticated;

drop policy if exists raport_ujian_praktik_mapel_baca on public.raport_ujian_praktik_mapel;
create policy raport_ujian_praktik_mapel_baca on public.raport_ujian_praktik_mapel
  for select to authenticated using (public.is_staff());

drop policy if exists raport_ujian_praktik_mapel_tambah on public.raport_ujian_praktik_mapel;
create policy raport_ujian_praktik_mapel_tambah on public.raport_ujian_praktik_mapel
  for insert to authenticated with check (public.ujian_praktik_mapel_boleh_tulis(kelas_id));

drop policy if exists raport_ujian_praktik_mapel_ubah on public.raport_ujian_praktik_mapel;
create policy raport_ujian_praktik_mapel_ubah on public.raport_ujian_praktik_mapel
  for update to authenticated
  using (public.ujian_praktik_mapel_boleh_tulis(kelas_id))
  with check (public.ujian_praktik_mapel_boleh_tulis(kelas_id));

drop policy if exists raport_ujian_praktik_mapel_hapus on public.raport_ujian_praktik_mapel;
create policy raport_ujian_praktik_mapel_hapus on public.raport_ujian_praktik_mapel
  for delete to authenticated using (public.ujian_praktik_mapel_boleh_tulis(kelas_id));

notify pgrst, 'reload schema';

-- Cek sesudah jalan: buka Leger Rombel SMP dan SMK — pemilih "Mapel Ujian
-- Praktik" aktif; pilih Bahasa Indonesia, kolom berubah jadi "Ujian Praktik
-- (Bahasa Indonesia)", isi nilai satu siswa, lalu cek pratinjau rapor siswa
-- itu: baris Ujian Praktik (Bahasa Indonesia) di II. Muatan Kewilayahan.
