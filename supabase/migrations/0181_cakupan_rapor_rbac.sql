-- Migrasi 0181 — Cakupan Raport Siswa per peran (adjustable via RBAC).
-- Keputusan user 18 Des 2026: khusus rapor, hanya Superadmin/pimpinan yang
-- bisa melihat semua kelas; wali kelas hanya rombelnya supaya fokus.
-- Setting ini TIDAK dikunci di kode: sesudah migrasi ini, Superadmin bisa
-- mengubahnya kapan saja di panel Hak Akses (RBAC) -> pilih peran ->
-- modul Raport Siswa -> izin Lihat + Cakupan data (Semua kelas / Rombel
-- sendiri). Migrasi ini hanya memasang nilai bawaannya di database.
-- Aman dijalankan ulang. Jalankan setelah 0180.

-- Kolom cakupan data per modul (0063); ditambahkan bila belum ada.
alter table public.rbac_permissions
  add column if not exists cakupan text not null default 'semua';

-- Pimpinan: lihat rapor semua kelas.
insert into public.rbac_permissions (peran_id, modul, lihat, buat, ubah, hapus, cakupan)
select r.id, 'Raport Siswa', true, false, false, false, 'semua'
from public.rbac_roles r
where r.kunci in ('ketua_yayasan', 'kepala_sekolah', 'wakil_kepala_sekolah')
on conflict (peran_id, modul) do update
  set lihat = true, cakupan = 'semua';

-- Wali kelas (dan guru pengajar bila nanti diberi izin Lihat): hanya
-- rombel yang diwalikan. Izin Lihat/Buat/Ubah/Hapus tidak diubah di sini.
insert into public.rbac_permissions (peran_id, modul, lihat, buat, ubah, hapus, cakupan)
select r.id, 'Raport Siswa', r.kunci = 'wali_kelas', r.kunci = 'wali_kelas',
       r.kunci = 'wali_kelas', r.kunci = 'wali_kelas', 'sendiri'
from public.rbac_roles r
where r.kunci in ('wali_kelas', 'guru_pengajar')
on conflict (peran_id, modul) do update
  set cakupan = 'sendiri';

-- Operator/Admin TU/staff sekolah: tidak ada akses rapor secara bawaan.
-- Cakupan dipasang 'sendiri' supaya bila izin Lihat dinyalakan lagi lewat
-- panel RBAC, bawaannya tetap rombel sendiri, bukan semua kelas.
insert into public.rbac_permissions (peran_id, modul, lihat, buat, ubah, hapus, cakupan)
select r.id, 'Raport Siswa', false, false, false, false, 'sendiri'
from public.rbac_roles r
where r.kunci in ('operator', 'staff_adm', 'staff_sekolah')
on conflict (peran_id, modul) do update
  set lihat = false, buat = false, ubah = false, hapus = false,
      cakupan = 'sendiri';

-- Superadmin terkunci: selalu semua kelas (tidak perlu baris izin).
notify pgrst, 'reload schema';
