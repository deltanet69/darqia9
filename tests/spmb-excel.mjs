// Uji parser impor Excel SPMB — jalankan: node --experimental-strip-types tests/spmb-excel.mjs
import assert from 'node:assert/strict'
import { KOLOM, aoaSpmb, parseSpmb, rowImporSpmb, tanggalSel } from '../app/utils/spmbExcel.ts'
import { normalizeRecord } from '../app/composables/useSpmbAdmin.ts'
import { kekuranganSpmb } from '../app/utils/spmbLengkap.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }
const ayah = { nama: 'Ahmad', hubungan: 'Ayah Kandung', nik: '3216000000000001', wa: '081234567890', tgl_lahir: '1980-01-02', pekerjaan: 'Pekerja Lainnya', pekerjaan_lain: 'Ojol', alamat: 'Jl. Melati 1', kecamatan: 'Babelan', kabupaten_kota: 'Kab. Bekasi' }
const lama = normalizeRecord({ id: 'SPMB27-SMK-AAAAAA', jenjang: 'SMK IT Attaqwa 9', s_nama: 'Budi', s_nisn: '0012345678', s_jk: 'Laki-laki', jurusan: 'Teknik Komputer & Jaringan', status: 'Diterima', ayah, wali_sumber: 'ayah', notif_ke: 'ayah', o_nama: 'Ahmad', o_hp: '081234567890', dokumen: { kk: 'SPMB27-SMK-AAAAAA/dokumen/kk-a.jpg' } })
const legacy = normalizeRecord({ id: 'SPMB27-SMK-CCCCCC', jenjang: 'SMK IT Attaqwa 9', s_nama: 'Cici', s_nisn: '0099999999', s_jk: 'Perempuan', jurusan: 'Desain Komunikasi Visual', o_nama: 'Siti', o_hub: 'Ibu', o_hp: '085200000000', o_nik: '3216000000000002' })
const smp = normalizeRecord({ id: 'SPMB27-SMP-BBBBBB', jenjang: 'SMP IT Bina Cendekia Assalam', s_nama: 'Sari', s_nisn: '1111111111', s_jk: 'Perempuan' })
const ctx = { key: 'SMK', records: [lama, legacy, smp] }
const [BAGIAN, JUDUL] = aoaSpmb([])
const kol = (bagian, judul) => { const i = KOLOM.findIndex(c => c.bagian === bagian && c.judul === judul); assert.ok(i >= 0, `${bagian}/${judul}`); return i }
const baris = (isi) => { const r = JUDUL.map(() => ''); for (const [k, v] of Object.entries(isi)) { const [b, j] = k.split('|'); r[kol(b, j)] = v } return r }
const file = (...rows) => [BAGIAN, JUDUL, ...rows]
const siswaBaru = { 'DATA SISWA|Nama Lengkap': 'Ani', 'DATA SISWA|NISN': '0098765432', 'DATA SISWA|Jenis Kelamin (L/P)': 'P', 'PENDAFTARAN|Jurusan / Minat': 'Desain Komunikasi Visual', 'DATA IBU|Nama Lengkap': 'Rina', 'DATA IBU|No. HP/WA': '081300000000' }

cek('tanggalSel menerima serial Excel, HH/BB/TTTT, ISO, dan nama bulan', () => {
  assert.equal(tanggalSel(40616), '2011-03-14')
  assert.equal(tanggalSel('14/03/2011'), '2011-03-14')
  assert.equal(tanggalSel('2011-03-14'), '2011-03-14')
  assert.equal(tanggalSel('14 Maret 2011'), '2011-03-14')
  assert.equal(tanggalSel(''), '')
  assert.equal(tanggalSel('31/02/2011'), null)
})

cek('template: baris bagian + nama kolom; bagian lengkap', () => {
  assert.deepEqual([...new Set(BAGIAN)], ['PENDAFTARAN', 'DATA SISWA', 'SEKOLAH ASAL', 'DATA AYAH', 'DATA IBU', 'DATA WALI', 'DOKUMEN (TAUTAN)', 'INFO SISTEM (TIDAK DIIMPOR)'])
  assert.equal(BAGIAN.length, JUDUL.length)
})

cek('ekspor: data ayah lengkap, pekerjaan lainnya, path dokumen; pendaftar lama tanpa ayah/ibu memakai data penerima', () => {
  const [, , r1, r2] = aoaSpmb([lama, legacy])
  assert.equal(r1[kol('DATA AYAH', 'NIK')], '3216000000000001')
  assert.equal(r1[kol('DATA AYAH', 'Pekerjaan')], 'Lainnya: Ojol')
  assert.equal(r1[kol('DATA AYAH', 'Tanggal Lahir (HH/BB/TTTT)')], '02/01/1980')
  assert.match(r1[kol('DATA AYAH', 'Alamat Lengkap')], /Jl\. Melati 1, Kec\. Babelan, Kab\. Bekasi/)
  assert.equal(r1[kol('DATA WALI', 'Wali Siswa (Ayah/Ibu/Orang lain)')], 'Sama dengan Ayah')
  assert.equal(r1[kol('DOKUMEN (TAUTAN)', 'Kartu Keluarga (KK)')], 'SPMB27-SMK-AAAAAA/dokumen/kk-a.jpg')
  assert.equal(r2[kol('DATA IBU', 'Nama Lengkap')], 'Siti')
  assert.equal(r2[kol('DATA IBU', 'No. HP/WA')], '085200000000')
  assert.equal(r2[kol('PENDAFTARAN', 'Notifikasi WA ke (Ayah/Ibu/Wali)')], 'Ibu')
})

cek('ekspor lalu impor ulang tanpa perubahan = dilewati (termasuk pendaftar lama)', () => {
  const h = parseSpmb(aoaSpmb([lama, legacy]), ctx)
  assert.deepEqual(h.map(x => x.status), ['dilewati', 'dilewati'])
})

cek('baris baru: ID dibuat, angka dipulihkan, ayah jadi penerima notifikasi', () => {
  const [r] = parseSpmb(file(baris({ ...siswaBaru, 'DATA SISWA|NISN': 98765432, 'DATA AYAH|Nama Lengkap': 'Joko', 'DATA AYAH|No. HP/WA': 81299990000, 'DATA SISWA|Tanggal Lahir (HH/BB/TTTT)': '01/07/2012', 'SEKOLAH ASAL|Nama Sekolah': 'SMPN 1', 'SEKOLAH ASAL|NPSN': 20212345 })), ctx)
  assert.equal(r.status, 'siap', r.alasan)
  assert.equal(r.baru, true)
  assert.match(r.data.id, /^SPMB27-SMK-[A-Z0-9]{6}$/)
  assert.equal(r.data.s_nisn, '0098765432')
  assert.equal(r.data.s_tgl, '2012-07-01')
  assert.equal(r.data.ayah.wa, '081299990000')
  assert.equal(r.data.notif_ke, 'ayah')
  assert.equal(r.data.o_nama, 'Joko')
  assert.equal(r.data.o_hp, '081299990000')
  assert.equal(r.data.s_sekolah, 'SMPN 1')
  assert.equal(r.data.sekolah_asal.npsn, '20212345')
  const row = rowImporSpmb(r.data)
  assert.equal(row.ayah.nama, 'Joko')
  assert.equal(row.via, 'Manual')
})

cek('perbarui: hanya kolom yang berubah; data lain & penerima tetap', () => {
  const [r] = parseSpmb(file(baris({ 'PENDAFTARAN|ID SPMB': 'spmb27-smk-aaaaaa', 'DATA IBU|Nama Lengkap': 'Rina', 'DATA IBU|No. HP/WA': '081300000000' })), ctx)
  assert.equal(r.status, 'siap', r.alasan)
  assert.equal(r.baru, false)
  assert.equal(r.data.s_nama, 'Budi')
  assert.equal(r.data.ayah.pekerjaan_lain, 'Ojol')
  assert.equal(r.data.ibu.nama, 'Rina')
  assert.equal(r.data.notif_ke, 'ayah')
  assert.equal(r.data.o_nama, 'Ahmad')
})

cek('data TU minimal (nama siswa + nama & WA ortu) masuk; tanpa WA/nama ortu ditolak', () => {
  const h = parseSpmb(file(
    baris({ 'DATA SISWA|Nama Lengkap': 'Dodi', 'DATA AYAH|Nama Lengkap': 'Pak Dodi', 'DATA AYAH|No. HP/WA': '081211110000' }),
    baris({ 'DATA SISWA|Nama Lengkap': 'Eka', 'DATA AYAH|Nama Lengkap': 'Pak Eka' }),
    baris({ 'DATA SISWA|Nama Lengkap': 'Fani', 'DATA IBU|No. HP/WA': '081211110001' }),
    baris({ 'DATA AYAH|Nama Lengkap': 'Tanpa Anak', 'DATA AYAH|No. HP/WA': '081211110002' })
  ), ctx)
  assert.deepEqual(h.map(x => x.status), ['siap', 'gagal', 'gagal', 'gagal'])
  assert.equal(h[0].data.s_nisn, '')
  assert.equal(h[0].data.o_hp, '081211110000')
  assert.equal(h[0].data.notif_ke, 'ayah')
  assert.match(h[1].alasan, /No\. HP\/WA/)
  assert.match(h[3].alasan, /Nama lengkap siswa/)
})

cek('kekuranganSpmb: data impor minimal belum lengkap; formulir online lengkap = kosong', () => {
  const [r] = parseSpmb(file(baris({ 'DATA SISWA|Nama Lengkap': 'Dodi', 'DATA AYAH|Nama Lengkap': 'Pak', 'DATA AYAH|No. HP/WA': '081211110000' })), ctx)
  const kurang = kekuranganSpmb(r.data)
  assert.ok(kurang.includes('NISN') && kurang.includes('Data ibu') && kurang.includes('Kartu Keluarga (KK)'))
  const o = { nama: 'A', hubungan: 'Ayah Kandung', nik: '3216000000000001', no_kk: '3216000000000009', tempat_lahir: 'Bekasi', tgl_lahir: '1980-01-01', wa: '081200000000', pendidikan: 'S1', pekerjaan: 'Wiraswasta', penghasilan: '< 1 juta', alamat: 'Jl. A', desa_kelurahan: 'Babelan Kota' }
  const lengkap = { jenjang: 'SMK IT Attaqwa 9', jurusan: 'Desain Komunikasi Visual', s_nama: 'X', s_nisn: '0012345678', s_jk: 'Laki-laki', s_tempat: 'Bekasi', s_tgl: '2011-01-01', s_status_anak: 'Anak Kandung', s_anak_ke: 1, s_jml_saudara: 2, s_agama: 'Islam', s_ukuran_baju: 'M', s_sekolah: 'SMPN 1', ayah: o, ibu: { ...o, hubungan: 'Ibu Kandung' }, wali_sumber: 'ayah', notif_ke: 'ayah', dokumen: { kk: 'a', akta: 'a', ktp_ayah: 'a', ktp_ibu: 'a', foto: 'a' } }
  assert.deepEqual(kekuranganSpmb(lengkap), [])
  assert.deepEqual(kekuranganSpmb({ ...lengkap, wali_sumber: 'lain' }), ['Data wali', 'KTP Wali'])
  assert.deepEqual(kekuranganSpmb({ ...lengkap, notif_ke: 'wali' }), ['Penerima notifikasi WhatsApp'])
})

cek('ditolak: NISN ganda, ID jenjang lain, ID tak dikenal, NIK ayah salah, NISN pendek; jurusan kosong boleh', () => {
  const h = parseSpmb(file(
    baris({ ...siswaBaru, 'DATA SISWA|NISN': '0012345678' }),
    baris({ ...siswaBaru, 'DATA SISWA|NISN': '2222222222' }),
    baris({ ...siswaBaru, 'DATA SISWA|NISN': '2222222222' }),
    baris({ 'PENDAFTARAN|ID SPMB': 'SPMB27-SMP-BBBBBB', 'DATA SISWA|Agama': 'Islam' }),
    baris({ 'PENDAFTARAN|ID SPMB': 'SPMB27-SMK-ZZZZZZ', 'DATA SISWA|Agama': 'Islam' }),
    baris({ ...siswaBaru, 'DATA SISWA|NISN': '3333333333', 'PENDAFTARAN|Jurusan / Minat': '' }),
    baris({ ...siswaBaru, 'DATA SISWA|NISN': '4444444444', 'DATA AYAH|NIK': 3216 }),
    baris({ ...siswaBaru, 'DATA SISWA|NISN': '123' }),
    baris({})
  ), ctx)
  assert.deepEqual(h.map(x => x.status), ['gagal', 'siap', 'gagal', 'gagal', 'gagal', 'siap', 'gagal', 'gagal'])
  assert.match(h[0].alasan, /SPMB27-SMK-AAAAAA/)
  assert.match(h[3].alasan, /jenjang SMP/)
  assert.match(h[6].alasan, /DATA AYAH · NIK/)
  assert.match(h[7].alasan, /10 digit/)
})

console.log(`\n${lulus} tes lulus`)
