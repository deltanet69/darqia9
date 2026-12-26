// Tes fungsi murni RBAC — jalankan: node --experimental-strip-types tests/rbac.mjs
import assert from 'node:assert'
import {
  RBAC_MODUL, RBAC_SEED_IZIN, RBAC_SEED_PERAN, hitungIzin, izinKosong,
  terapkanCentang, kolomPenuh, penugasanDari, dalamCakupan, bisaAkses,
  modulDariJudul, modulDariPath, subDariPath, lengkapiSub, agregatModul, kunciSub,
  RBAC_SUBMODUL, RBAC_KUNCI, RBAC_DAUN, jenjangAkun, lintasJenjang,
  RBAC_MODUL_CAKUPAN, RBAC_SEED_CAKUPAN, cakupanRaporDariRbac, cakupanSiswaDariRbac, rombelWaliIds,
  MODUL_SUPERADMIN_SAJA, modulSuperadminSaja
} from '../app/composables/rbacCore.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

cek('25 modul (termasuk Tiketing & Monitoring Database), 9 peran bawaan, superadmin terkunci', () => {
  assert.equal(RBAC_MODUL.length, 25)
  assert.equal(RBAC_SEED_PERAN.length, 9)
  assert.equal(RBAC_SEED_PERAN[0].kunci, 'superadmin')
  assert.equal(RBAC_SEED_PERAN[0].terkunci, true)
})

cek('izin bawaan sesuai brief aksesaplikasi.md', () => {
  const I = RBAC_SEED_IZIN
  assert.equal(hitungIzin(I.superadmin), 100)
  // Yayasan/Kepsek/Wakasek: baca seluruh modul, tanpa ubah (kecuali buat tiket)
  for (const p of ['ketua_yayasan', 'kepala_sekolah', 'wakil_kepala_sekolah']) {
    assert.ok(RBAC_MODUL.every(m => I[p][m].lihat), p)
    assert.ok(RBAC_MODUL.every(m => !I[p][m].ubah && !I[p][m].hapus), p)
  }
  // Operator: CRUD Akademik, CBT, LMS, Konten, SPMB, Perpus; tanpa Keuangan & menu Sistem.
  // Khusus rapor (18 Des 2026): Operator/Admin TU tanpa akses bawaan.
  for (const m of ['Data Siswa', 'Manajemen CBT', 'LMS', 'Konten Website', 'SPMB', 'Perpustakaan Digital']) assert.equal(I.operator[m].hapus, true, m)
  for (const p of ['operator', 'staff_adm']) {
    assert.equal(I[p]['Raport Siswa'].lihat, false, p)
    assert.equal(I[p]['Raport Siswa'].ubah, false, p)
  }
  assert.equal(I.operator['Manajemen CBT/rooms'].buat, true)
  for (const m of ['Keuangan Sekolah', 'Manajemen User', 'Hak Akses (RBAC)']) assert.equal(I.operator[m].lihat, false, m)
  assert.equal(I.operator['Agenda Mengajar'].buat, true)
  // Staff Adm: CRUD Akademik & Keuangan, tanpa CBT
  assert.equal(I.staff_adm['Keuangan Sekolah/pembayaran'].buat, true)
  assert.equal(I.staff_adm['Tabungan Siswa'].hapus, true)
  assert.equal(I.staff_adm['Manajemen CBT'].lihat, false)
  // Guru: absensi siswa hanya ringkasan, jadwal & mapel read-only, tanpa Data Siswa / Raport / Keuangan
  const g = I.guru_pengajar
  assert.equal(g['Absensi Siswa/overview'].lihat, true)
  assert.equal(g['Absensi Siswa/detail'].lihat, false)
  assert.equal(g['Jadwal Pelajaran/kelas'].ubah, false)
  assert.equal(g['Master Mapel'].ubah, false)
  for (const m of ['Data Siswa', 'Raport Siswa', 'Keuangan Sekolah', 'Data Guru & Staff']) assert.equal(g[m].lihat, false, m)
  assert.equal(g['Tiketing'].buat, true)
  // Wali kelas = guru + kelola kelas, raport, presensi siswa rinci
  const w = I.wali_kelas
  assert.equal(w['Manajemen Kelas/daftar'].ubah, true)
  assert.equal(w['Raport Siswa'].buat, true)
  assert.equal(w['Absensi Siswa/detail'].lihat, true)
  assert.equal(w['LMS/exams'].buat, true)
  // Guru & wali kelas: Manajemen Ujian hanya Lihat (susulan malam, buka pelanggaran dari satu panel)
  for (const izin of [g, w]) {
    assert.equal(izin['Manajemen CBT/management'].lihat, true)
    assert.equal(izin['LMS/management'].lihat, true)
    assert.equal(izin['Manajemen CBT/management'].ubah, false)
    assert.equal(izin['LMS/management'].ubah, false)
  }
})

cek('centang ubah otomatis menyalakan lihat', () => {
  const izin = terapkanCentang(izinKosong(), 'Data Siswa', 'ubah', true)
  assert.equal(izin['Data Siswa'].ubah, true)
  assert.equal(izin['Data Siswa'].lihat, true)
})

cek('mematikan lihat membersihkan seluruh baris modul', () => {
  let izin = terapkanCentang(izinKosong(), 'Data Siswa', 'hapus', true)
  izin = terapkanCentang(izin, 'Data Siswa', 'lihat', false)
  assert.deepEqual(izin['Data Siswa'], { lihat: false, buat: false, ubah: false, hapus: false })
})

cek('kolomPenuh hanya untuk superadmin', () => {
  assert.equal(kolomPenuh(RBAC_SEED_IZIN.superadmin, 'hapus'), true)
  assert.equal(kolomPenuh(RBAC_SEED_IZIN.operator, 'hapus'), false)
  assert.equal(kolomPenuh(RBAC_SEED_IZIN.ketua_yayasan, 'lihat'), true)
  assert.equal(kolomPenuh(RBAC_SEED_IZIN.operator, 'lihat'), false)
})

cek('satu pengguna satu peran: penugasan ditemukan unik per subjek', () => {
  const daftar = [
    { subjekId: 'guru-1', nama: 'Bu Dewi', peranId: 'p-guru', jenjang: ['SMK'] },
    { subjekId: 'guru-2', nama: 'Pak Budi', peranId: 'p-wali', jenjang: ['SMP', 'SMK'] }
  ]
  assert.equal(penugasanDari(daftar, 'guru-1').peranId, 'p-guru')
  assert.equal(penugasanDari(daftar, 'tidak-ada'), null)
})

cek('cakupan jenjang: guru SMK saja tidak masuk SMP', () => {
  const p = { subjekId: 'guru-1', nama: 'Bu Dewi', peranId: 'p-guru', jenjang: ['SMK'] }
  assert.equal(dalamCakupan(p, 'SMK'), true)
  assert.equal(dalamCakupan(p, 'SMP'), false)
  assert.equal(dalamCakupan(null, 'SMK'), false)
})

cek('bisaAkses: terkunci selalu boleh, guru tidak bisa hapus keuangan', () => {
  const superadmin = RBAC_SEED_PERAN[0]
  assert.equal(bisaAkses(superadmin, RBAC_SEED_IZIN.superadmin, 'Keuangan Sekolah', 'hapus'), true)
  const guru = RBAC_SEED_PERAN.find(r => r.kunci === 'guru_pengajar')
  assert.equal(bisaAkses(guru, RBAC_SEED_IZIN.guru_pengajar, 'Keuangan Sekolah', 'lihat'), false)
  assert.equal(bisaAkses(guru, RBAC_SEED_IZIN.guru_pengajar, 'Manajemen CBT', 'hapus'), true)
  assert.equal(bisaAkses(null, null, 'Dashboard', 'lihat'), false)
})

cek('pemetaan judul menu ke modul', () => {
  assert.equal(modulDariJudul('Absensi guru & staff'), 'Absensi Guru')
  assert.equal(modulDariJudul('Manajemen CBT'), 'Manajemen CBT')
  assert.equal(modulDariJudul('Hak Akses (RBAC)'), 'Hak Akses (RBAC)')
  assert.equal(modulDariJudul('Profil saya'), null)
})

cek('pemetaan path: Log Aktivitas & Tabungan terjaga', () => {
  assert.equal(modulDariPath('/adminv2/log-aktivitas'), 'Log Aktivitas')
})

cek('pemetaan path ke modul (absensi-guru bukan absensi siswa)', () => {
  assert.equal(modulDariPath('/adminv2/absensi-guru'), 'Absensi Guru')
  assert.equal(modulDariPath('/adminv2/absensi'), 'Absensi Siswa')
  assert.equal(modulDariPath('/adminv2/modul-ajar/abc'), 'Modul Pembelajaran')
  assert.equal(modulDariPath('/adminv2/rbac'), 'Hak Akses (RBAC)')
  assert.equal(modulDariPath('/adminv2/profil'), null)
  assert.equal(modulDariPath('/adminv2'), 'Dashboard')
})


cek('sub-modul tanpa baris tersimpan mewarisi modul utama', () => {
  const izin = izinKosong()
  izin['Absensi Siswa'] = { lihat: true, buat: false, ubah: true, hapus: false }
  lengkapiSub(izin, k => k === 'Absensi Siswa/monitoring')
  assert.deepEqual(izin['Absensi Siswa/overview'], { lihat: true, buat: false, ubah: true, hapus: false })
  assert.deepEqual(izin['Absensi Siswa/monitoring'], { lihat: false, buat: false, ubah: false, hapus: false })
})

cek('baris modul utama = gabungan (OR) sub-modulnya', () => {
  const izin = terapkanCentang(izinKosong(), kunciSub('Manajemen CBT', 'bank'), 'buat', true)
  agregatModul(izin)
  assert.deepEqual(izin['Manajemen CBT'], { lihat: true, buat: true, ubah: false, hapus: false })
  assert.deepEqual(izin['LMS'], { lihat: false, buat: false, ubah: false, hapus: false })
})

cek('seed guru (brief): CBT lihat ujian/ruang/kartu, bank soal CRUD, LMS buat ujian harian', () => {
  const g = RBAC_SEED_IZIN.guru_pengajar
  assert.equal(g['Manajemen CBT/rooms'].lihat, true)
  assert.equal(g['Manajemen CBT/rooms'].buat, false)
  assert.equal(g['Manajemen CBT/exams'].ubah, false)
  assert.equal(g['Manajemen CBT/bank'].buat, true)
  assert.equal(g['Manajemen CBT/bank'].hapus, true)
  assert.equal(g['LMS/cards'].ubah, false)
  assert.equal(g['LMS/exams'].buat, true)
  assert.equal(RBAC_SEED_IZIN.superadmin['Manajemen CBT/rooms'].hapus, true)
})

cek('kunci izin = modul + semua sub-modul; daun tanpa modul yang punya sub', () => {
  const jumlahSub = Object.values(RBAC_SUBMODUL).reduce((n, a) => n + a.length, 0)
  assert.equal(RBAC_KUNCI.length, 25 + jumlahSub)
  assert.ok(!RBAC_DAUN.includes('Manajemen CBT'))
  assert.ok(RBAC_DAUN.includes('Dashboard') && RBAC_DAUN.includes('LMS/seb'))
})

cek('halaman Pembayaran = sub-modul Keuangan; Tiketing masuk RBAC', () => {
  assert.equal(modulDariPath('/adminV2/keuangan/pembayaran'), 'Keuangan Sekolah')
  assert.equal(subDariPath('/adminV2/keuangan/pembayaran'), 'pembayaran')
  assert.equal(subDariPath('/adminV2/keuangan'), null)
  assert.equal(modulDariPath('/adminV2/tiketing'), 'Tiketing')
  assert.equal(modulDariJudul('Tiketing'), 'Tiketing')
})

cek('switcher jenjang: penugasan SMK + SMP, atau berjadwal di SMP & SMK', () => {
  const dua = ['SMK', 'SMP']
  assert.deepEqual(jenjangAkun(dua, false, []), dua)
  assert.deepEqual(jenjangAkun(dua, false, ['SMP']), dua)
  assert.deepEqual(jenjangAkun(dua, true, []), dua)
  assert.deepEqual(jenjangAkun(['SMK'], false, ['SMP', 'SMK']), dua)
  assert.deepEqual(jenjangAkun(['SMP'], true, ['SMP', 'SMK']), dua)
  assert.deepEqual(jenjangAkun(['SMK'], false, ['SMP']), ['SMP'])
  assert.deepEqual(jenjangAkun(['SMK'], false, []), ['SMK'])
  assert.deepEqual(jenjangAkun(['SMK'], true, ['SMP']), ['SMK'])
  for (const kunci of ['superadmin', 'ketua_yayasan', 'kepala_sekolah', 'wakil_kepala_sekolah', 'operator', 'staff_adm']) assert.ok(lintasJenjang({ kunci }))
  assert.ok(!lintasJenjang({ kunci: 'guru_pengajar' }))
  assert.ok(!lintasJenjang({ kunci: 'khusus_bdbceee5' }))
})



cek('cakupan rapor adjustable via RBAC: bawaan pimpinan semua, wali rombelnya', () => {
  assert.ok(RBAC_MODUL_CAKUPAN.includes('Raport Siswa'))
  for (const p of ['ketua_yayasan', 'kepala_sekolah', 'wakil_kepala_sekolah']) {
    assert.equal(RBAC_SEED_CAKUPAN[p]['Raport Siswa'], 'semua', p)
    assert.equal(RBAC_SEED_IZIN[p]['Raport Siswa'].lihat, true, p)
  }
  assert.equal(RBAC_SEED_CAKUPAN.wali_kelas['Raport Siswa'], 'sendiri')
  assert.equal(RBAC_SEED_IZIN.wali_kelas['Raport Siswa'].lihat, true)
  for (const p of ['operator', 'staff_adm', 'guru_pengajar', 'staff_sekolah']) {
    assert.equal(RBAC_SEED_CAKUPAN[p]['Raport Siswa'], 'sendiri', p)
    assert.equal(RBAC_SEED_IZIN[p]['Raport Siswa'].lihat, false, p)
  }
})

cek('cakupanRaporDariRbac mengikuti setting RBAC peran', () => {
  const dasar = { adalahSuperadmin: false, penegakanAktif: true, bolehLihatRapor: true, cakupan: 'semua' }
  // Superadmin selalu semua kelas, apa pun settingnya.
  assert.equal(cakupanRaporDariRbac({ ...dasar, adalahSuperadmin: true, bolehLihatRapor: false, cakupan: 'sendiri' }), 'semua')
  // Belum ditugaskan peran = masa peralihan, tidak dibatasi.
  assert.equal(cakupanRaporDariRbac({ ...dasar, penegakanAktif: false, bolehLihatRapor: false, cakupan: 'sendiri' }), 'semua')
  // Pimpinan: Lihat + cakupan semua.
  assert.equal(cakupanRaporDariRbac(dasar), 'semua')
  // Wali kelas: Lihat + cakupan sendiri = rombelnya saja.
  assert.equal(cakupanRaporDariRbac({ ...dasar, cakupan: 'sendiri' }), 'rombel-saya')
  // Operator/Admin TU bawaan: tanpa Lihat = tidak ada akses.
  assert.equal(cakupanRaporDariRbac({ ...dasar, bolehLihatRapor: false }), 'tidak-ada')
  assert.equal(cakupanRaporDariRbac({ ...dasar, bolehLihatRapor: false, cakupan: 'sendiri' }), 'tidak-ada')
})

cek('Pengaturan Rapor & Leger hanya Superadmin (menu + rute terpetakan, bukan selalu boleh)', () => {
  assert.deepEqual(MODUL_SUPERADMIN_SAJA, ['Pengaturan Rapor & Leger'])
  assert.equal(modulDariJudul('Pengaturan Rapor & Leger'), 'Pengaturan Rapor & Leger')
  assert.equal(modulDariPath('/adminV2/pengaturan-rapor'), 'Pengaturan Rapor & Leger')
  assert.equal(modulSuperadminSaja(modulDariJudul('Pengaturan Rapor & Leger')), true)
  assert.equal(modulSuperadminSaja(modulDariPath('/adminV2/pengaturan-rapor')), true)
  // Modul lain tidak ikut terkunci; Profil saya tetap selalu boleh.
  assert.equal(modulSuperadminSaja(modulDariJudul('Agenda mengajar')), false)
  assert.equal(modulDariJudul('Profil saya'), null)
  // Bukan modul centang RBAC: tidak bisa dibuka untuk guru dari panel Hak Akses.
  assert.equal(RBAC_MODUL.includes('Pengaturan Rapor & Leger'), false)
})

cek('cakupan Data Siswa: wali hanya rombel sendiri (lihat+ubah), peran lain tidak berubah', () => {
  assert.ok(RBAC_MODUL_CAKUPAN.includes('Data Siswa'))
  // Wali kelas: Lihat + Ubah, tanpa Buat/Hapus, cakupan rombel sendiri.
  assert.equal(RBAC_SEED_CAKUPAN.wali_kelas['Data Siswa'], 'sendiri')
  assert.deepEqual(
    (({ lihat, buat, ubah, hapus }) => ({ lihat, buat, ubah, hapus }))(RBAC_SEED_IZIN.wali_kelas['Data Siswa']),
    { lihat: true, buat: false, ubah: true, hapus: false })
  // Pimpinan/Operator/Admin TU/staff sekolah: semua kelas seperti sebelumnya.
  for (const p of ['ketua_yayasan', 'kepala_sekolah', 'wakil_kepala_sekolah', 'operator', 'staff_adm', 'staff_sekolah']) {
    assert.equal(RBAC_SEED_CAKUPAN[p]['Data Siswa'], 'semua', p)
  }
  // Guru pengajar tetap tanpa Lihat Data Siswa; cakupan sendiri = pengaman.
  assert.equal(RBAC_SEED_CAKUPAN.guru_pengajar['Data Siswa'], 'sendiri')
  assert.equal(RBAC_SEED_IZIN.guru_pengajar['Data Siswa'].lihat, false)
  assert.equal(RBAC_SEED_IZIN.operator['Data Siswa'].hapus, true)
  assert.equal(RBAC_SEED_IZIN.staff_adm['Data Siswa'].hapus, true)
})

cek('cakupanSiswaDariRbac + rombelWaliIds (multi-rombel, tanpa rombel)', () => {
  const dasar = { adalahSuperadmin: false, penegakanAktif: true, bolehLihatSiswa: true, cakupan: 'semua' }
  assert.equal(cakupanSiswaDariRbac({ ...dasar, adalahSuperadmin: true, cakupan: 'sendiri' }), 'semua')
  assert.equal(cakupanSiswaDariRbac({ ...dasar, penegakanAktif: false, cakupan: 'sendiri' }), 'semua')
  assert.equal(cakupanSiswaDariRbac(dasar), 'semua')
  assert.equal(cakupanSiswaDariRbac({ ...dasar, cakupan: 'sendiri' }), 'rombel-saya')
  assert.equal(cakupanSiswaDariRbac({ ...dasar, bolehLihatSiswa: false, cakupan: 'sendiri' }), 'tidak-ada')
  const kelas = [
    { id: 'a', homeroomTeacherId: 'guru-1' },
    { id: 'b', homeroomTeacherId: 'guru-2' },
    { id: 'c', homeroomTeacherId: 'guru-1' },
    { id: 'd', homeroomTeacherId: null }
  ]
  assert.deepEqual(rombelWaliIds(kelas, 'guru-1'), ['a', 'c'])
  assert.deepEqual(rombelWaliIds(kelas, 'guru-9'), [])
  assert.deepEqual(rombelWaliIds(kelas, null), [])
  assert.deepEqual(rombelWaliIds(kelas, ''), [])
})

console.log(`\n${lulus} tes lulus`)
