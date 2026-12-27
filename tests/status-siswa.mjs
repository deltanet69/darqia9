// Uji logika murni status & arsip siswa — jalankan: node --experimental-strip-types tests/status-siswa.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  STATUS_SISWA, TAB_STATUS_SISWA, badgeStatusSiswa, barisRiwayatStatus, bolehUbahStatusSiswa,
  idNonaktifImporReplace, labelStatusSiswa, payloadUbahStatus, validasiUbahStatus
} from '../app/utils/statusSiswa.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

cek('label UI Pindah Sekolah / Lulus-Alumni, nilai DB tetap', () => {
  assert.equal(labelStatusSiswa('Pindah'), 'Pindah Sekolah')
  assert.equal(labelStatusSiswa('Lulus'), 'Lulus/Alumni')
  assert.equal(labelStatusSiswa('Aktif'), 'Aktif')
  assert.equal(labelStatusSiswa('Nonaktif'), 'Nonaktif')
  assert.deepEqual(STATUS_SISWA.map(s => s.nilai), ['Aktif', 'Nonaktif', 'Pindah', 'Lulus'])
})

cek('badge warna per status berbeda', () => {
  const semua = STATUS_SISWA.map(s => badgeStatusSiswa(s.nilai))
  assert.equal(new Set(semua).size, 4)
  assert.match(badgeStatusSiswa('Aktif'), /047857/)
  assert.match(badgeStatusSiswa('Pindah'), /B54708/)
  assert.match(badgeStatusSiswa('Lulus'), /1D4ED8/)
})

cek('tab status: Aktif dulu, Semua terakhir, tanpa Calon Siswa', () => {
  assert.deepEqual(TAB_STATUS_SISWA.map(t => t.nilai), ['Aktif', 'Nonaktif', 'Pindah', 'Lulus', 'all'])
})

cek('validasi: tanggal wajib, status sama ditolak, pindah tanpa sekolah tujuan boleh', () => {
  assert.match(validasiUbahStatus('Aktif', { statusBaru: 'Pindah', tanggalEfektif: '' }), /Tanggal/)
  assert.match(validasiUbahStatus('Aktif', { statusBaru: 'Aktif', tanggalEfektif: '2026-12-18' }), /sama/)
  assert.equal(validasiUbahStatus('Aktif', { statusBaru: 'Pindah', tanggalEfektif: '2026-12-18' }), null)
  assert.equal(validasiUbahStatus('Pindah', { statusBaru: 'Aktif', tanggalEfektif: '2026-12-18' }), null)
})

cek('payload selalu sinkron student_status + active', () => {
  assert.deepEqual(payloadUbahStatus({ statusBaru: 'Nonaktif', tanggalEfektif: '2026-12-18' }, false),
    { student_status: 'Nonaktif', active: false })
  assert.equal(payloadUbahStatus({ statusBaru: 'Aktif', tanggalEfektif: '2026-12-18' }, false).active, true)
  assert.equal(payloadUbahStatus({ statusBaru: 'Lulus', tanggalEfektif: '2026-12-18' }, false).active, false)
})

cek('sebelum SQL 0179: kolom keterangan tidak ikut payload (tidak error)', () => {
  const p = payloadUbahStatus(
    { statusBaru: 'Pindah', tanggalEfektif: '2026-12-18', alasan: 'Ikut orang tua', sekolahTujuan: 'SMP Contoh', nomorSurat: '421/01' }, false)
  assert.deepEqual(Object.keys(p).sort(), ['active', 'student_status'])
})

cek('sesudah SQL 0179: keterangan pindah tersimpan, kembali Aktif membersihkan', () => {
  const p = payloadUbahStatus(
    { statusBaru: 'Pindah', tanggalEfektif: '2026-12-18', alasan: ' Ikut orang tua ', sekolahTujuan: 'SMP Contoh', nomorSurat: '' }, true)
  assert.equal(p.status_date, '2026-12-18')
  assert.equal(p.status_reason, 'Ikut orang tua')
  assert.equal(p.transfer_school, 'SMP Contoh')
  assert.equal(p.transfer_letter_no, null)
  const balik = payloadUbahStatus({ statusBaru: 'Aktif', tanggalEfektif: '2027-01-05', alasan: 'Kembali' }, true)
  assert.equal(balik.transfer_school, null)
  assert.equal(balik.transfer_letter_no, null)
  assert.equal(balik.active, true)
})

cek('baris riwayat lengkap status lama/baru + diubah_oleh', () => {
  const r = barisRiwayatStatus('siswa-1', 'Aktif',
    { statusBaru: 'Pindah', tanggalEfektif: '2026-12-18', alasan: 'Ikut orang tua', sekolahTujuan: 'SMP Contoh', nomorSurat: '421/01' }, 'user-9')
  assert.deepEqual(r, {
    student_id: 'siswa-1', status_lama: 'Aktif', status_baru: 'Pindah', tanggal_efektif: '2026-12-18',
    alasan: 'Ikut orang tua', sekolah_tujuan: 'SMP Contoh', nomor_surat: '421/01', diubah_oleh: 'user-9'
  })
})

cek('RBAC: hanya Superadmin + Admin TU (staff_adm), guru/wali ditolak', () => {
  assert.equal(bolehUbahStatusSiswa({ adalahSuperadmin: true, kunciPeran: null, penegakanAktif: true }), true)
  assert.equal(bolehUbahStatusSiswa({ adalahSuperadmin: false, kunciPeran: 'staff_adm', penegakanAktif: true }), true)
  assert.equal(bolehUbahStatusSiswa({ adalahSuperadmin: false, kunciPeran: 'guru_pengajar', penegakanAktif: true }), false)
  assert.equal(bolehUbahStatusSiswa({ adalahSuperadmin: false, kunciPeran: 'wali_kelas', penegakanAktif: true }), false)
  assert.equal(bolehUbahStatusSiswa({ adalahSuperadmin: false, kunciPeran: 'operator', penegakanAktif: true }), false)
  // Masa peralihan RBAC: akun belum ditugaskan peran belum ditegakkan (aturan lama repo).
  assert.equal(bolehUbahStatusSiswa({ adalahSuperadmin: false, kunciPeran: null, penegakanAktif: false }), true)
})

cek('impor replace tidak menimpa Pindah/Lulus/Calon jadi Nonaktif', () => {
  const lama = [
    { id: 'a', nisn: '001', student_status: 'Aktif' },
    { id: 'b', nisn: '002', student_status: 'Pindah' },
    { id: 'c', nisn: '003', student_status: 'Lulus' },
    { id: 'd', nisn: '004', student_status: 'Calon Siswa' },
    { id: 'e', nisn: '005', student_status: 'Nonaktif' },
    { id: 'f', nisn: '006', student_status: 'Aktif' }
  ]
  assert.deepEqual(idNonaktifImporReplace(lama, ['006']), ['a']) // 'e' sudah Nonaktif, tidak diulang
  // NISN berubah: NISN lama '001' absen dari file, tetapi id 'a' hadir
  // lewat NIS-nya -> tidak boleh jadi Nonaktif (insiden 26 Des 2026).
  assert.deepEqual(idNonaktifImporReplace(lama, ['006'], ['a']), [])
})

cek('portal ortu: status Keluar sudah dibersihkan, non-aktif tetap ditolak active', () => {
  const src = readFileSync(new URL('../server/utils/ortuSesi.ts', import.meta.url), 'utf8')
  assert.ok(!src.includes("'Keluar'"))
  assert.match(src, /!siswa\?\.active/)
})

cek('halaman Data Siswa: tab status + modal Ubah Status terpasang, tombol hapus lama lebur', () => {
  const index = readFileSync(new URL('../app/pages/adminV2/siswa/index.vue', import.meta.url), 'utf8')
  assert.match(index, /TAB_STATUS_SISWA/)
  assert.match(index, /UbahStatusSiswaModal/)
  assert.ok(!index.includes('Nonaktifkan Siswa?'))
  const store = readFileSync(new URL('../app/composables/useAdminStudents.ts', import.meta.url), 'utf8')
  assert.match(store, /ubahStatusSiswa/)
  assert.match(store, /student_status_history/)
  assert.match(store, /idNonaktifImporReplace/)
})

console.log(`\n${lulus} tes lulus`)
