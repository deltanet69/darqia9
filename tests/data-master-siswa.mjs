// Uji logika murni data master siswa — jalankan: node --experimental-strip-types tests/data-master-siswa.mjs
import assert from 'node:assert/strict'
import { kekuranganMaster, selaraskanMasterDariSpmb, validasiMasterForm } from '../app/utils/dataMasterSiswa.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

const lengkap = {
  name: 'Ahmad Contoh', nisn: '0012345678', gender: 'L', birth_place: 'Bekasi', birth_date: '2011-05-17',
  nik: '3201000000000001', family_card_number: '3201000000000002', religion: 'Islam',
  birth_order: 2, siblings_count: 3, previous_school: 'SMP Contoh 1',
  address: 'Jl. Contoh No. 1', rt: '003', rw: '005', village: 'Bahagia', district: 'Babelan',
  city: 'Kab. Bekasi', province: 'Jawa Barat', postal_code: '17610', living_type: 'Bersama orang tua',
  father_name: 'Bapak Contoh', father_nik: '3201000000000003', father_birth_year: 1985,
  father_education: 'SMA / sederajat', father_job: 'Karyawan swasta', father_income: 'Rp3.000.001 – Rp5.000.000',
  father_phone: '081200000001',
  mother_name: 'Ibu Contoh', mother_nik: '3201000000000004', mother_birth_year: 1988,
  mother_education: 'SMA / sederajat', mother_job: 'Ibu rumah tangga', mother_income: 'Tidak berpenghasilan',
  mother_phone: '081200000002'
}

cek('baris lengkap tidak ada kekurangan', () => {
  assert.deepEqual(kekuranganMaster(lengkap), [])
})

cek('field kosong dan format salah terdeteksi per label', () => {
  const kurang = kekuranganMaster({ ...lengkap, nik: '123', nisn: '', father_phone: '021555', birth_order: 5, siblings_count: 3 })
  assert.ok(kurang.includes('NIK siswa'))
  assert.ok(kurang.includes('NISN'))
  assert.ok(kurang.includes('No. HP/WA ayah'))
  assert.ok(kurang.includes('Jumlah saudara'))
})

cek('provinsi/kode pos tidak wajib sebelum migrasi 0163 (kolom belum ada)', () => {
  const kolomAda = Object.keys(lengkap).filter(k => k !== 'province' && k !== 'postal_code')
  const row = { ...lengkap, province: null, postal_code: null }
  assert.deepEqual(kekuranganMaster(row, { kolomAda }), [])
  assert.ok(kekuranganMaster(row).includes('Provinsi'))
})

cek('wali hanya wajib bila tidak tinggal dengan orang tua', () => {
  const row = { ...lengkap, living_type: 'Wali' }
  assert.ok(kekuranganMaster(row, { wali: null }).includes('Nama wali'))
  assert.deepEqual(kekuranganMaster(row, { wali: { name: 'Paman Contoh', nik: '3201000000000005', phone: '081200000003' } }), [])
  assert.deepEqual(kekuranganMaster(lengkap, { wali: null }), [])
})

const reg = {
  s_nama: 'AHMAD CONTOH', s_nisn: '0012345678', s_nik: '3201000000000001', s_jk: 'Laki-laki',
  s_tempat: 'Bekasi', s_tgl: '2011-05-17', s_anak_ke: 2, s_jml_saudara: 3, s_agama: 'Islam',
  s_sekolah: 'SMP Contoh 1', s_hp: '081299999999', wali_sumber: 'ayah',
  ayah: {
    nama: 'Bapak Contoh', hubungan: 'Ayah', nik: '3201000000000003', no_kk: '3201000000000002',
    tgl_lahir: '1985-03-02', pendidikan: 'SMA / sederajat', pekerjaan: 'Karyawan swasta',
    penghasilan: 'Rp3.000.001 – Rp5.000.000', wa: '081200000001', email: 'ayah@contoh.id',
    alamat: 'Jl. Contoh No. 1 RT 003 RW 005', desa_kelurahan: 'Bahagia', kecamatan: 'Babelan',
    kabupaten_kota: 'Kab. Bekasi', provinsi: 'Jawa Barat', kode_pos: '17610'
  },
  ibu: {
    nama: 'Ibu Contoh', hubungan: 'Ibu', nik: '3201000000000004', no_kk: '3201000000000002',
    tgl_lahir: '1988-07-09', pendidikan: 'SMA / sederajat', pekerjaan: 'Ibu rumah tangga',
    penghasilan: 'Tidak berpenghasilan', wa: '081200000002', email: ''
  }
}

cek('mapping SPMB mengisi hanya yang kosong, master dipertahankan', () => {
  const master = { name: 'Ahmad Contoh', nisn: '0012345678', religion: 'Islam', address: 'Alamat Lama No. 9' }
  const { patch, konflik } = selaraskanMasterDariSpmb(master, reg)
  assert.equal(patch.address, undefined)
  assert.equal(patch.rt, '003')
  assert.equal(patch.rw, '005')
  assert.equal(patch.village, 'Bahagia')
  assert.equal(patch.province, 'Jawa Barat')
  assert.equal(patch.father_birth_year, 1985)
  assert.equal(patch.family_card_number, '3201000000000002')
  assert.deepEqual(konflik, [])
})

cek('beda isi field pokok = konflik, tidak ditimpa', () => {
  const master = { ...lengkap, name: 'Ahmad Berbeda', birth_date: '2011-05-18', nik: '3201000000000099' }
  const { patch, konflik } = selaraskanMasterDariSpmb(master, reg)
  assert.equal(patch.name, undefined)
  assert.equal(patch.birth_date, undefined)
  assert.deepEqual(konflik.map(k => k.field).sort(), ['birth_date', 'name', 'nik'])
  assert.equal(konflik.find(k => k.field === 'name').master, 'Ahmad Berbeda')
})

cek('kontak mengikuti SPMB terbaru, yang tidak valid tidak dipakai', () => {
  const master = { ...lengkap, phone: '081200000000', father_email: 'lama@contoh.id' }
  const { patch, kontakDiperbarui } = selaraskanMasterDariSpmb(master, reg)
  assert.equal(patch.phone, '081299999999')
  assert.equal(patch.father_email, 'ayah@contoh.id')
  assert.deepEqual(kontakDiperbarui.sort(), ['father_email', 'phone'])
  const rusak = selaraskanMasterDariSpmb(master, { ...reg, s_hp: '021555' })
  assert.equal(rusak.patch.phone, undefined)
})

cek('patch menghormati kolom yang ada (tanpa provinsi/kode pos sebelum migrasi)', () => {
  const { patch } = selaraskanMasterDariSpmb({}, reg, { kolomAda: ['name', 'nisn', 'village'] })
  assert.deepEqual(Object.keys(patch).sort(), ['name', 'nisn', 'village'])
})

cek('validasi form: lengkap lolos, field asing diabaikan, wali kondisional', () => {
  const ok = validasiMasterForm({ ...lengkap, student_id: 'jahat', grade: 'SMP' })
  assert.deepEqual(ok.kurang, [])
  assert.equal(ok.nilai.student_id, undefined)
  assert.equal(ok.nilai.grade, undefined)
  const waliKurang = validasiMasterForm({ ...lengkap, living_type: 'Asrama / pondok' })
  assert.ok(waliKurang.kurang.includes('Nama wali'))
  assert.ok(waliKurang.kurang.includes('Hubungan wali dengan siswa'))
  const waliOk = validasiMasterForm({
    ...lengkap, living_type: 'Wali',
    wali_nama: 'Paman Contoh', wali_hubungan: 'Paman', wali_nik: '3201000000000005', wali_phone: '+6281200000003'
  })
  assert.deepEqual(waliOk.kurang, [])
  assert.equal(waliOk.wali.phone, '081200000003')
})

cek('validasi form menolak format salah', () => {
  const hasil = validasiMasterForm({ ...lengkap, family_card_number: '123', father_birth_year: 2020, mother_phone: 'bukan-nomor' })
  assert.ok(hasil.kurang.includes('No. Kartu Keluarga'))
  assert.ok(hasil.kurang.includes('Tahun lahir ayah'))
  assert.ok(hasil.kurang.includes('No. HP/WA ibu'))
})

cek('kasus screenshot: master ayah/ibu hanya nama+pekerjaan, sisanya terisi dari SPMB', () => {
  // Detail Data Siswa admin membaca kolom students father_*/mother_*; di lapangan
  // hanya nama + pekerjaan yang terisi, HP/email/pendidikan/penghasilan kosong.
  const master = {
    father_name: 'Bapak Contoh', father_job: 'Karyawan swasta',
    mother_name: 'Ibu Contoh', mother_job: 'Ibu rumah tangga'
  }
  const { patch, konflik } = selaraskanMasterDariSpmb(master, reg)
  assert.equal(patch.father_name, undefined)
  assert.equal(patch.father_job, undefined)
  assert.equal(patch.mother_name, undefined)
  assert.equal(patch.mother_job, undefined)
  assert.equal(patch.father_phone, '081200000001')
  assert.equal(patch.father_email, 'ayah@contoh.id')
  assert.equal(patch.father_education, 'SMA / sederajat')
  assert.equal(patch.father_income, 'Rp3.000.001 – Rp5.000.000')
  assert.equal(patch.father_nik, '3201000000000003')
  assert.equal(patch.father_birth_year, 1985)
  assert.equal(patch.mother_phone, '081200000002')
  assert.equal(patch.mother_education, 'SMA / sederajat')
  assert.equal(patch.mother_income, 'Tidak berpenghasilan')
  assert.equal(patch.mother_nik, '3201000000000004')
  assert.equal(patch.mother_birth_year, 1988)
  // Alamat siswa kosong diisi dari alamat ayah SPMB (termasuk wilayahnya).
  assert.equal(patch.address, 'Jl. Contoh No. 1 RT 003 RW 005')
  assert.equal(patch.village, 'Bahagia')
  assert.equal(patch.district, 'Babelan')
  assert.equal(patch.city, 'Kab. Bekasi')
  assert.equal(patch.province, 'Jawa Barat')
  assert.equal(patch.postal_code, '17610')
  assert.deepEqual(konflik, [])
})

console.log(`\n${lulus} uji lulus`)
