// Uji parser impor Excel SPMB — jalankan: node --experimental-strip-types tests/spmb-excel.mjs
import assert from 'node:assert/strict'
import { HEADER_SPMB, aoaSpmb, namaBerkasZip, parseSpmb, tanggalSel } from '../app/utils/spmbExcel.ts'
import { normalizeRecord } from '../app/composables/useSpmbAdmin.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }
const lama = normalizeRecord({ id: 'SPMB27-SMK-AAAAAA', jenjang: 'SMK IT Attaqwa 9', s_nama: 'Budi', s_nisn: '0012345678', s_jk: 'Laki-laki', jurusan: 'Teknik Komputer & Jaringan', o_hp: '081234567890', status: 'Diterima' })
const smp = normalizeRecord({ id: 'SPMB27-SMP-BBBBBB', jenjang: 'SMP IT Bina Cendekia Assalam', s_nama: 'Sari', s_nisn: '1111111111', s_jk: 'Perempuan' })
const ctx = { key: 'SMK', records: [lama, smp] }
const baris = (isi) => HEADER_SPMB.map(h => isi[h] ?? '')

cek('tanggalSel menerima serial Excel, HH/BB/TTTT, ISO, dan nama bulan', () => {
  assert.equal(tanggalSel(40616), '2011-03-14')
  assert.equal(tanggalSel('14/03/2011'), '2011-03-14')
  assert.equal(tanggalSel('2011-03-14'), '2011-03-14')
  assert.equal(tanggalSel('14 Maret 2011'), '2011-03-14')
  assert.equal(tanggalSel(''), '')
  assert.equal(tanggalSel('31/02/2011'), null)
})

cek('ekspor lalu impor ulang tanpa perubahan = dilewati', () => {
  const [r] = parseSpmb(aoaSpmb([lama]), ctx)
  assert.equal(r.status, 'dilewati')
})

cek('baris baru: ID dibuat, NISN angka & HP angka dipulihkan, JK L/P, jurusan kanonis', () => {
  const [r] = parseSpmb([HEADER_SPMB, baris({ 'Nama Siswa': 'Ani', NISN: 98765432, 'Jenis Kelamin (L/P)': 'p', 'Jurusan / Minat': 'teknik komputer & jaringan', 'No. HP/WA Wali': 81299990000, 'Tanggal Lahir Siswa (HH/BB/TTTT)': '01/07/2012' })], ctx)
  assert.equal(r.status, 'siap')
  assert.equal(r.baru, true)
  assert.match(r.data.id, /^SPMB27-SMK-[A-Z0-9]{6}$/)
  assert.equal(r.data.s_nisn, '0098765432')
  assert.equal(r.data.o_hp, '081299990000')
  assert.equal(r.data.s_jk, 'Perempuan')
  assert.equal(r.data.jurusan, 'Teknik Komputer & Jaringan')
  assert.equal(r.data.via, 'Manual')
  assert.equal(r.data.s_tgl, '2012-07-01')
})

cek('perbarui: sel kosong mempertahankan data lama', () => {
  const [r] = parseSpmb([HEADER_SPMB, baris({ 'ID SPMB': 'spmb27-smk-aaaaaa', 'Asal Sekolah': 'SMPN 1 Babelan' })], ctx)
  assert.equal(r.status, 'siap')
  assert.equal(r.baru, false)
  assert.equal(r.data.s_nama, 'Budi')
  assert.equal(r.data.status, 'Diterima')
  assert.equal(r.data.s_sekolah, 'SMPN 1 Babelan')
})

cek('ditolak: NISN ganda (DB & dalam file), ID jenjang lain, ID tak dikenal, jurusan SMK kosong', () => {
  const hasil = parseSpmb([
    HEADER_SPMB,
    baris({ 'Nama Siswa': 'Ganda', NISN: '0012345678', 'Jenis Kelamin (L/P)': 'L', 'Jurusan / Minat': 'Desain Komunikasi Visual' }),
    baris({ 'Nama Siswa': 'A', NISN: '2222222222', 'Jenis Kelamin (L/P)': 'L', 'Jurusan / Minat': 'Desain Komunikasi Visual' }),
    baris({ 'Nama Siswa': 'B', NISN: '2222222222', 'Jenis Kelamin (L/P)': 'L', 'Jurusan / Minat': 'Desain Komunikasi Visual' }),
    baris({ 'ID SPMB': 'SPMB27-SMP-BBBBBB' }),
    baris({ 'ID SPMB': 'SPMB27-SMK-ZZZZZZ' }),
    baris({ 'Nama Siswa': 'C', NISN: '3333333333', 'Jenis Kelamin (L/P)': 'L' }),
    baris({ 'Nama Siswa': 'D', NISN: '123', 'Jenis Kelamin (L/P)': 'L', 'Jurusan / Minat': 'Desain Komunikasi Visual' }),
    baris({ 'Nama Siswa': 'E', NISN: 123, 'Jenis Kelamin (L/P)': 'L', 'Jurusan / Minat': 'Desain Komunikasi Visual' }),
    baris({})
  ], ctx)
  assert.deepEqual(hasil.map(h => h.status), ['gagal', 'siap', 'gagal', 'gagal', 'gagal', 'gagal', 'gagal', 'gagal'])
  assert.match(hasil[0].alasan, /SPMB27-SMK-AAAAAA/)
  assert.match(hasil[3].alasan, /jenjang SMP/)
  assert.match(hasil[5].alasan, /Jurusan wajib/)
})

cek('namaBerkasZip: label dokumen + ekstensi tetap walau nama dipotong', () => {
  assert.equal(namaBerkasZip('dokumen/kk-foto.jpg'), 'Kartu Keluarga (KK) - foto.jpg')
  assert.match(namaBerkasZip(`dokumen/akta-${'x'.repeat(120)}.pdf`), /^Akta Kelahiran Siswa - x+\.pdf$/)
  assert.equal(namaBerkasZip('bukti-pendaftaran.pdf'), 'bukti-pendaftaran.pdf')
})

console.log(`\n${lulus} tes lulus`)
