-- Migrasi 0190 — Cakupan Data Siswa per peran (adjustable via RBAC).
-- Keputusan user 26 Des 2026: "pokoknya walikelas hanya lihat data siswa
-- kelas nya saja, dan bisa update" — akun wali kelas hanya melihat dan
-- mengupdate data siswa rombel perwaliannya, bukan seluruh data siswa.
-- Setting ini TIDAK dikunci di kode: sesudah migrasi ini, Superadmin bisa
-- mengubahnya kapan saja di panel Hak Akses (RBAC) -> pilih peran ->
-- modul Data Siswa -> izin Lihat/Ubah + Cakupan data (Semua kelas /
-- Rombel sendiri). Migrasi ini hanya memasang nilai bawaannya di database,
-- karena baris rbac_permissions Data Siswa yang sudah tersimpan menang
-- atas seed kode. Aman dijalankan ulang. Jalankan setelah 0189.
-- Urutan rilis paket ini: jalankan SQL ini -> push dari laptop -> deploy
-- (sesudah ujian calon 27 Des 2026). Kode aman sebelum SQL ini jalan;
-- batas wali di live efektif sesudah SQL ini dijalankan.

-- Kolom cakupan data per modul (0063); ditambahkan bila belum ada.
alter table public.rbac_permissions
  add column if not exists cakupan text not null default 'semua';

-- Wali kelas: Lihat + Ubah Data Siswa, cakupan rombel sendiri.
-- Buat/Hapus dimatikan (tambah siswa baru & import massal bukan hak wali).
insert into public.rbac_permissions (peran_id, modul, lihat, buat, ubah, hapus, cakupan)
select r.id, 'Data Siswa', true, false, true, false, 'sendiri'
from public.rbac_roles r
where r.kunci = 'wali_kelas'
on conflict (peran_id, modul) do update
  set lihat = true, buat = false, ubah = true, hapus = false,
      cakupan = 'sendiri';

-- Pimpinan, Operator, Admin TU, staff sekolah: cakupan semua kelas.
-- Izin Lihat/Buat/Ubah/Hapus mereka TIDAK diubah di sini.
insert into public.rbac_permissions (peran_id, modul, lihat, buat, ubah, hapus, cakupan)
select r.id, 'Data Siswa', false, false, false, false, 'semua'
from public.rbac_roles r
where r.kunci in ('ketua_yayasan', 'kepala_sekolah', 'wakil_kepala_sekolah',
                  'operator', 'staff_adm', 'staff_sekolah')
on conflict (peran_id, modul) do update
  set cakupan = 'semua';

-- Guru pengajar: cakupan rombel sendiri sebagai pengaman, supaya bila
-- izin Lihat Data Siswa dinyalakan kelak lewat panel RBAC, bawaannya
-- tetap rombel yang diwalikan, bukan semua siswa. Izin tidak diubah.
insert into public.rbac_permissions (peran_id, modul, lihat, buat, ubah, hapus, cakupan)
select r.id, 'Data Siswa', false, false, false, false, 'sendiri'
from public.rbac_roles r
where r.kunci = 'guru_pengajar'
on conflict (peran_id, modul) do update
  set cakupan = 'sendiri';

-- Superadmin terkunci: selalu semua kelas (tidak perlu baris izin).
notify pgrst, 'reload schema';
