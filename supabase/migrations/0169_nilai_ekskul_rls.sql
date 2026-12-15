-- 0169: Nilai Ekstrakurikuler bisa disimpan wali rombel.
-- Akar masalah: policy tulis lama = is_superadmin() OR rbac_can('Manajemen Kelas','ubah');
-- rbac_can mencocokkan auth.uid(), padahal penugasan RBAC guru subjeknya teachers.id,
-- jadi wali kelas selalu ditolak RLS (Superadmin profil lolos). Pola tetangga
-- raport_kokurikuler (wali rombel siswa) yang benar.
-- Gerbang baru nilai_ekskul_boleh_tulis(student_id): Superadmin (app_is_superadmin)
-- ATAU wali rombel siswa itu ATAU izin ubah sub-modul 'Manajemen Kelas/ekskul'
-- (mewarisi modul utama bila baris sub-modul belum tersimpan, sama seperti aplikasi;
-- subjek penugasan boleh auth uid atau teachers.id; peran terkunci lolos).
-- rbac_can global TIDAK diubah di sini (raport_keputusan punya bug subjek sama, di luar cakupan).
-- Aman dijalankan ulang.

create or replace function public.nilai_ekskul_boleh_tulis(p_student_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_is_superadmin()
    or exists (
      select 1
      from public.students s
      join public.classes c on c.id = s.class_id
      join public.teachers t on t.id = c.homeroom_teacher_id
      where s.id = p_student_id and t.user_id = (select auth.uid())
    )
    or exists (
      select 1
      from public.rbac_assignments ra
      join public.rbac_roles rr on rr.id = ra.peran_id
      left join public.rbac_permissions ps on ps.peran_id = rr.id and ps.modul = 'Manajemen Kelas/ekskul'
      left join public.rbac_permissions pm on pm.peran_id = rr.id and pm.modul = 'Manajemen Kelas'
      where (ra.subjek_id = (select auth.uid())::text
             or ra.subjek_id in (select t.id::text from public.teachers t where t.user_id = (select auth.uid())))
        and (rr.terkunci
             or case when ps.peran_id is not null then coalesce(ps.ubah, false)
                     else coalesce(pm.ubah, false) end)
    )
$$;
revoke all on function public.nilai_ekskul_boleh_tulis(uuid) from public, anon;
grant execute on function public.nilai_ekskul_boleh_tulis(uuid) to authenticated;

alter table public.nilai_ekskul enable row level security;

drop policy if exists nilai_ekskul_baca on public.nilai_ekskul;
create policy nilai_ekskul_baca on public.nilai_ekskul
  for select to authenticated using (public.is_staff());

drop policy if exists nilai_ekskul_tulis on public.nilai_ekskul;
drop policy if exists nilai_ekskul_tambah on public.nilai_ekskul;
create policy nilai_ekskul_tambah on public.nilai_ekskul
  for insert to authenticated with check (public.nilai_ekskul_boleh_tulis(student_id));

drop policy if exists nilai_ekskul_ubah on public.nilai_ekskul;
create policy nilai_ekskul_ubah on public.nilai_ekskul
  for update to authenticated
  using (public.nilai_ekskul_boleh_tulis(student_id))
  with check (public.nilai_ekskul_boleh_tulis(student_id));

drop policy if exists nilai_ekskul_hapus on public.nilai_ekskul;
create policy nilai_ekskul_hapus on public.nilai_ekskul
  for delete to authenticated using (public.nilai_ekskul_boleh_tulis(student_id));

notify pgrst, 'reload schema';

-- Cek sesudah jalan: login sebagai wali rombel (bukan Superadmin), simpan Nilai
-- Ekstrakurikuler rombelnya di Manajemen Kelas > Detail Kelas > Ekskul — harus tersimpan.
