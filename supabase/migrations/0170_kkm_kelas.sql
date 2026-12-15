-- 0170: KKM bisa disesuaikan per rombel (semua mapel, per tahun ajaran + semester).
-- Bawaan tetap ketentuan tingkat-semester raport (mis. XI sem1 = 80); baris di tabel ini
-- adalah override-nya. Berlaku untuk Agenda Mengajar, Kelas Detail > Nilai, dan raport/leger.
-- CBT tetap memakai subjects.kkm. Reset = hapus baris override.
-- Yang boleh mengubah: Superadmin atau wali rombel itu (RLS di server yang memutuskan).
-- Aman dijalankan ulang.

create table if not exists public.kkm_kelas (
  kelas_id uuid not null references public.classes(id) on delete cascade,
  tahun_ajaran text not null,
  semester smallint not null check (semester in (1, 2)),
  kkm smallint not null check (kkm between 0 and 100),
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (kelas_id, tahun_ajaran, semester)
);

create or replace function public.kkm_kelas_boleh_tulis(p_kelas_id uuid)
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
revoke all on function public.kkm_kelas_boleh_tulis(uuid) from public, anon;
grant execute on function public.kkm_kelas_boleh_tulis(uuid) to authenticated;

alter table public.kkm_kelas enable row level security;
revoke all on table public.kkm_kelas from public, anon;
grant select, insert, update, delete on table public.kkm_kelas to authenticated;

drop policy if exists kkm_kelas_baca on public.kkm_kelas;
create policy kkm_kelas_baca on public.kkm_kelas
  for select to authenticated using (public.is_staff());

drop policy if exists kkm_kelas_tambah on public.kkm_kelas;
create policy kkm_kelas_tambah on public.kkm_kelas
  for insert to authenticated with check (public.kkm_kelas_boleh_tulis(kelas_id));

drop policy if exists kkm_kelas_ubah on public.kkm_kelas;
create policy kkm_kelas_ubah on public.kkm_kelas
  for update to authenticated
  using (public.kkm_kelas_boleh_tulis(kelas_id))
  with check (public.kkm_kelas_boleh_tulis(kelas_id));

drop policy if exists kkm_kelas_hapus on public.kkm_kelas;
create policy kkm_kelas_hapus on public.kkm_kelas
  for delete to authenticated using (public.kkm_kelas_boleh_tulis(kelas_id));

notify pgrst, 'reload schema';

-- Cek sesudah jalan: di Agenda Mengajar, kartu "KKM kelas ini" tampil ketentuan
-- tingkat-semester (bukan 75); Superadmin/wali rombel bisa Simpan KKM / Reset di kartu itu.
