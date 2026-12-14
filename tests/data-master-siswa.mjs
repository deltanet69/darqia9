// Uji logika murni data master siswa — jalankan: node --experimental-strip-types tests/data-master-siswa.mjs
import assert from 'node:assert/strict'
import { KOLOM_BARU_0164, calonDariSpmb, kekuranganMaster, selaraskanMasterDariSpmb, validasiMasterForm } from '../app/utils/dataMasterSiswa.ts'

let lulus = 0
const cek = (nama, fn) => { fn(); lulus++; console.log('ok -', nama) }

const lengkap = {
  name: 'Ahmad Contoh', nisn: '0012345678', gender: 'L', birth_place: 'Bekasi', birth_date: '2011-05-17',
  nik: '3201000000000001', family_card_number: '3201000000000002', religion: 'Islam',
  birth_order: 2, siblings_count: 3, child_status: 'Anak Kandung', shirt_size: 'L',
  previous_school: 'SMP Contoh 1',
  address: 'Jl. Contoh No. 1', rt: '003', rw: '005', village: 'Bahagia', district: 'Babelan',
  city: 'Kab. Bekasi', province: 'Jawa Barat', postal_code: '17610', living_type: 'Bersama orang tua',
  father_name: 'Bapak Contoh', father_relation: 'Ayah Kandung', father_nik: '3201000000000003',
  father_family_card_number: '3201000000000002', father_birth_place: 'Bekasi', father_birth_date: '1985-03-02',
  father_birth_year: 1985,
  father_education: 'SMA / sederajat', father_job: 'Karyawan swasta', father_income: 'Rp3.000.001 – Rp5.000.000',
  father_phone: '081200000001',
  mother_name: 'Ibu Contoh', mother_relation: 'Ibu Kandung', mother_nik: '3201000000000004',
  mother_family_card_number: '3201000000000002', mother_birth_place: 'Jakarta', mother_birth_date: '1988-07-09',
  mother_birth_year: 1988,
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
  assert.deepEqual(kekuranganMaster(row, { wali: { name: 'Paman Contoh', hubungan: 'Paman', nik: '3201000000000005', phone: '081200000003' } }), [])
  assert.ok(kekuranganMaster(row, { wali: { name: 'Paman Contoh', nik: '3201000000000005', phone: '081200000003' } }).includes('Hubungan wali dengan siswa'))
  assert.deepEqual(kekuranganMaster(lengkap, { wali: null }), [])
})

const reg = {
  id: 'reg-contoh-1', jurusan: 'TKJ', notif_ke: 'ibu',
  s_nama: 'AHMAD CONTOH', s_nisn: '0012345678', s_nik: '3201000000000001', s_jk: 'Laki-laki',
  s_tempat: 'Bekasi', s_tgl: '2011-05-17', s_anak_ke: 2, s_jml_saudara: 3, s_agama: 'Islam',
  s_status_anak: 'Anak Kandung', s_ukuran_baju: 'L',
  s_sekolah: 'SMP Contoh 1', s_hp: '081299999999', wali_sumber: 'ayah',
  sekolah_asal: {
    nama: 'SMP Contoh 1', npsn: '20200001', nsm: '121200000001', jenjang: 'SMP', status: 'Swasta',
    alamat_jalan: 'Jl. Sekolah No. 2', desa_kelurahan: 'Bahagia', kecamatan: 'Babelan',
    kabupaten_kota: 'Kab. Bekasi', provinsi: 'Jawa Barat', kode_pos: '17610', manual: false
  },
  dokumen: { kk: 'reg/dokumen/kk.pdf', akta: 'reg/dokumen/akta.pdf', foto: '' },
  ayah: {
    nama: 'Bapak Contoh', hubungan: 'Ayah Kandung', nik: '3201000000000003', no_kk: '3201000000000002',
    tempat_lahir: 'Bekasi', tgl_lahir: '1985-03-02', pendidikan: 'SMA / sederajat', pekerjaan: 'Karyawan swasta',
    penghasilan: 'Rp3.000.001 – Rp5.000.000', wa: '081200000001', email: 'ayah@contoh.id',
    alamat: 'Jl. Contoh No. 1 RT 003 RW 005', desa_kelurahan: 'Bahagia', kecamatan: 'Babelan',
    kabupaten_kota: 'Kab. Bekasi', provinsi: 'Jawa Barat', kode_pos: '17610'
  },
  ibu: {
    nama: 'Ibu Contoh', hubungan: 'Ibu Kandung', nik: '3201000000000004', no_kk: '3201000000000002',
    tempat_lahir: 'Jakarta', tgl_lahir: '1988-07-09', pendidikan: 'SMA / sederajat', pekerjaan: 'Ibu rumah tangga',
    penghasilan: 'Tidak berpenghasilan', wa: '081200000002', email: '',
    alamat: 'Jl. Contoh No. 1', desa_kelurahan: 'Bahagia', kecamatan: 'Babelan',
    kabupaten_kota: 'Kab. Bekasi', provinsi: 'Jawa Barat', kode_pos: '17610'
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
  const hasil = validasiMasterForm({ ...lengkap, family_card_number: '123', father_birth_year: 2020, father_birth_date: '', mother_phone: 'bukan-nomor' })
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

cek('mapping 0164: siswa, sekolah asal terstruktur, ortu lengkap, dokumen, jurusan, notif', () => {
  const c = calonDariSpmb(reg)
  assert.equal(c.child_status, 'Anak Kandung')
  assert.equal(c.shirt_size, 'L')
  assert.equal(c.spmb_major, 'TKJ')
  assert.equal(c.guardian_source, 'ayah')
  assert.equal(c.notification_recipient, 'ibu')
  assert.equal(c.spmb_registration_id, 'reg-contoh-1')
  assert.deepEqual(c.documents, { kk: 'reg/dokumen/kk.pdf', akta: 'reg/dokumen/akta.pdf' })
  assert.equal(c.previous_school_nsm, '121200000001')
  assert.equal(c.previous_school_level, 'SMP')
  assert.equal(c.previous_school_status, 'Swasta')
  assert.equal(c.previous_school_village, 'Bahagia')
  assert.equal(c.previous_school_district, 'Babelan')
  assert.equal(c.previous_school_city, 'Kab. Bekasi')
  assert.equal(c.previous_school_province, 'Jawa Barat')
  assert.equal(c.previous_school_postal_code, '17610')
  assert.equal(c.father_relation, 'Ayah Kandung')
  assert.equal(c.father_family_card_number, '3201000000000002')
  assert.equal(c.father_birth_place, 'Bekasi')
  assert.equal(c.father_birth_date, '1985-03-02')
  assert.equal(c.father_address, 'Jl. Contoh No. 1 RT 003 RW 005')
  assert.equal(c.father_postal_code, '17610')
  assert.equal(c.mother_relation, 'Ibu Kandung')
  assert.equal(c.mother_birth_date, '1988-07-09')
  assert.equal(c.mother_village, 'Bahagia')
  // Wali = ayah: guardian_* kosong, tidak mengarang wali terpisah.
  assert.equal(c.guardian_name, '')
  for (const k of KOLOM_BARU_0164) assert.ok(k in c, `calon memuat ${k}`)
})

cek('mapping 0164: wali orang lain lengkap ke guardian_*', () => {
  const c = calonDariSpmb({
    ...reg, wali_sumber: 'lain', notif_ke: 'wali',
    wali: {
      nama: 'Paman Contoh', hubungan: 'Paman', nik: '3201000000000005', no_kk: '3201000000000006',
      tempat_lahir: 'Bogor', tgl_lahir: '1979-01-20', email: 'paman@contoh.id', wa: '081200000003',
      pendidikan: 'S1', pekerjaan: 'Wirausaha', penghasilan: 'Rp5.000.000 — Rp10.000.000',
      alamat: 'Jl. Wali No. 3', desa_kelurahan: 'Kebalen', kecamatan: 'Babelan',
      kabupaten_kota: 'Kab. Bekasi', provinsi: 'Jawa Barat', kode_pos: '17610'
    }
  })
  assert.equal(c.guardian_name, 'Paman Contoh')
  assert.equal(c.guardian_relation, 'Paman')
  assert.equal(c.guardian_family_card_number, '3201000000000006')
  assert.equal(c.guardian_birth_date, '1979-01-20')
  assert.equal(c.guardian_education, 'S1')
  assert.equal(c.guardian_job, 'Wirausaha')
  assert.equal(c.guardian_village, 'Kebalen')
  assert.equal(c.notification_recipient, 'wali')
})

cek('mapping legacy o_*/ot_* tetap jalan sejauh datanya ada', () => {
  const c = calonDariSpmb({
    s_nama: 'Siswa Lama', wali_sumber: 'lain',
    o_nama: 'Paman Lama', o_hub: 'Paman', o_nik: '3201000000000005', o_hp: '081200000003',
    o_email: 'paman@contoh.id', o_tempat: 'Bogor', o_tgl: '1979-01-20', o_alamat: 'Jl. Lama No. 1',
    ot_nama: 'Bapak Lama', ot_hub: 'Ayah Kandung', ot_nik: '3201000000000003', ot_hp: '081200000001',
    ot_email: '-', ot_tempat: 'Bekasi', ot_tgl: '1985-03-02', ot_alamat: 'Jl. Lama No. 2'
  })
  assert.equal(c.guardian_name, 'Paman Lama')
  assert.equal(c.guardian_relation, 'Paman')
  assert.equal(c.guardian_birth_place, 'Bogor')
  assert.equal(c.father_name, 'Bapak Lama')
  assert.equal(c.father_relation, 'Ayah Kandung')
  assert.equal(c.father_birth_date, '1985-03-02')
  assert.equal(c.father_email, '')
})

cek('wajib baru 0164 terdeteksi; alamat ortu & sekolah asal selain nama opsional di gerbang', () => {
  const kurang = kekuranganMaster({ ...lengkap, child_status: '', shirt_size: '', father_relation: '', mother_family_card_number: '123', father_birth_date: '2020-01-01' })
  for (const l of ['Status anak', 'Ukuran baju', 'Hubungan ayah dengan siswa', 'No. KK ibu', 'Tanggal lahir ayah']) assert.ok(kurang.includes(l), l)
  // Tanpa alamat ayah/ibu, wilayah sekolah asal, dokumen, jurusan: tetap lengkap.
  assert.deepEqual(kekuranganMaster(lengkap), [])
})

cek('toleransi pra-migrasi 0164: kolom belum ada tidak wajib & tidak di-patch', () => {
  const kolomAda = Object.keys(lengkap).filter(k => !KOLOM_BARU_0164.includes(k))
  const row = Object.fromEntries(Object.entries(lengkap).filter(([k]) => !KOLOM_BARU_0164.includes(k)))
  assert.deepEqual(kekuranganMaster(row, { kolomAda }), [])
  const { patch } = selaraskanMasterDariSpmb({}, reg, { kolomAda })
  for (const k of KOLOM_BARU_0164) assert.equal(patch[k], undefined, k)
  const v = validasiMasterForm(lengkap, { kolomAda })
  for (const k of KOLOM_BARU_0164) assert.equal(v.nilai[k], undefined, k)
})

cek('dokumen digabung per kunci, yang sudah ada dipertahankan', () => {
  const { patch } = selaraskanMasterDariSpmb({ documents: { kk: 'lama/kk.pdf' } }, reg)
  assert.deepEqual(patch.documents, { kk: 'lama/kk.pdf', akta: 'reg/dokumen/akta.pdf' })
})

cek('validasi form: wali_* lama tersimpan awet ke guardian_*, format opsional dicek', () => {
  const v = validasiMasterForm({
    ...lengkap, living_type: 'Wali',
    wali_nama: 'Paman Contoh', wali_hubungan: 'Paman', wali_nik: '3201000000000005',
    wali_phone: '081200000003', wali_email: 'paman@contoh.id', wali_alamat: 'Jl. Wali No. 3',
    guardian_education: 'S1', guardian_postal_code: '1761'
  })
  assert.equal(v.nilai.guardian_name, 'Paman Contoh')
  assert.equal(v.nilai.guardian_relation, 'Paman')
  assert.equal(v.nilai.guardian_address, 'Jl. Wali No. 3')
  assert.equal(v.nilai.guardian_education, 'S1')
  assert.ok(v.kurang.includes('Kode pos wali'))
  const ok = validasiMasterForm({ ...lengkap, father_birth_year: null })
  assert.equal(ok.nilai.father_birth_year, 1985)
  assert.deepEqual(ok.kurang, [])
})


console.log(`\n${lulus} uji lulus`)
