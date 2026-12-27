// Uji template/impor/ekspor Excel Data Master Siswa — jalankan: node --experimental-strip-types tests/siswa-excel.mjs
import assert from 'node:assert/strict'
import {
  KOLOM_SISWA, KOLOM_IMPOR_SISWA, HEADER_SISWA, aoaDataSiswa, barisSiswaExcel,
  parseSiswa, parseSiswaCsv, gabungImporSiswa, tanggalSelSiswa,
  cocokkanImporSiswa, idHadirImporSiswa, ambilSemuaHalaman, uidRfidBentrok
} from '../app/utils/siswaExcel.ts'

let lulus = 0
const cek = async (nama, fn) => { await fn(); lulus++; console.log('ok -', nama) }

const contoh = {
  id: '00000000-0000-4000-8000-000000000001', nis: '0000001', nisn: '0012345678',
  nik: '3216000000000001', noKk: '3216000000000002', name: 'SISWA CONTOH', gender: 'L',
  level: 'SMK', className: 'X TKJ 1', major: 'TKJ', spmbMajor: 'Teknik Komputer & Jaringan',
  childStatus: 'Anak Kandung', shirtSize: 'L', birthPlace: 'BEKASI', birthDate: '2010-03-14',
  religion: 'Islam', birthOrder: 1, siblingsCount: 2, email: 'siswa@contoh.sch.id',
  phone: '081234567890', livingType: 'Bersama orang tua', transportation: 'Motor',
  distanceKm: 2.5, height: 165, weight: 55, headCircumference: 54, hobby: 'Membaca',
  ambition: 'Guru', entryYear: '2026', entryDate: '2026-07-13',
  address: 'Jl. Contoh 1', rt: '001', rw: '002', village: 'Desa Contoh',
  district: 'Babelan', city: 'Kab. Bekasi', province: 'Jawa Barat', postalCode: '17610',
  prevSchool: 'SMP CONTOH', prevSchoolNpsn: '20200001', prevSchoolNsm: '121200000001',
  prevSchoolLevel: 'SMP', prevSchoolStatus: 'Negeri', prevSchoolAddress: 'Jl. Sekolah 2',
  prevSchoolVillage: 'Desa Contoh', prevSchoolDistrict: 'Babelan', prevSchoolCity: 'Kab. Bekasi',
  prevSchoolProvince: 'Jawa Barat', prevSchoolPostalCode: '17610', prevSchoolManual: false,
  prevDiplomaNo: 'DN-001',
  fatherName: 'AYAH CONTOH', fatherRelation: 'Ayah Kandung', fatherNik: '3216000000000003',
  fatherFamilyCardNumber: '3216000000000002', fatherBirthPlace: 'BEKASI', fatherBirthDate: '1980-01-02',
  fatherBirthYear: '1980', fatherEducation: 'SMA', fatherJob: 'Wiraswasta', fatherIncome: '3-5 juta',
  fatherPhone: '081234567891', fatherEmail: 'ayah@contoh.sch.id', fatherAddress: 'Jl. Contoh 1',
  fatherVillage: 'Desa Contoh', fatherDistrict: 'Babelan', fatherCity: 'Kab. Bekasi',
  fatherProvince: 'Jawa Barat', fatherPostalCode: '17610',
  motherName: 'IBU CONTOH', motherRelation: 'Ibu Kandung', motherNik: '3216000000000004',
  motherFamilyCardNumber: '3216000000000002', motherBirthPlace: 'BEKASI', motherBirthDate: '1982-05-06',
  motherBirthYear: '1982', motherEducation: 'SMA', motherJob: 'Ibu Rumah Tangga', motherIncome: '-',
  motherPhone: '081234567892', motherEmail: 'ibu@contoh.sch.id', motherAddress: 'Jl. Contoh 1',
  motherVillage: 'Desa Contoh', motherDistrict: 'Babelan', motherCity: 'Kab. Bekasi',
  motherProvince: 'Jawa Barat', motherPostalCode: '17610',
  guardianName: '', guardianSource: 'ayah', notificationRecipient: 'ibu',
  status: 'Aktif', raportTtd: 'ibu', rfidUid: 'E280-1170-0000-021B', attendancePct: 98.5,
  notes: 'Catatan contoh', spmbRegistrationId: 'SPMB27-SMK-AAAAAA',
  documents: { kk: 'path/kk.jpg', akta: 'path/akta.jpg', foto: '' }
}

await cek('definisi kolom tunggal: 114 impor + 3 export-saja, tanpa duplikat', () => {
  assert.equal(KOLOM_SISWA.length, 117)
  assert.equal(KOLOM_IMPOR_SISWA.length, 114)
  assert.equal(new Set(HEADER_SISWA).size, 117)
  assert.equal(new Set(KOLOM_SISWA.map(c => c.kunci)).size, 117)
  assert.deepEqual(
    [...new Set(KOLOM_SISWA.map(c => c.bagian))],
    ['A. IDENTITAS & PENEMPATAN', 'B. ALAMAT SISWA', 'C. SEKOLAH ASAL', 'D. AYAH',
      'E. IBU', 'F. WALI', 'G. STATUS, ARSIP & OPERASIONAL', 'H. INFO SISTEM (TIDAK DIIMPOR)'])
  const grup = {}
  for (const c of KOLOM_SISWA) grup[c.bagian] = (grup[c.bagian] || 0) + 1
  assert.deepEqual(Object.values(grup), [29, 8, 13, 18, 18, 19, 9, 3])
  assert.deepEqual(KOLOM_SISWA.filter(c => c.wajibImpor).map(c => c.judul), ['NISN', 'Nama', 'Gender'])
  assert.deepEqual(KOLOM_SISWA.filter(c => c.exportSaja).map(c => c.judul),
    ['IDSiswa', 'IDPendaftaranSPMB', 'DokumenSPMB'])
})

await cek('round-trip ekspor -> impor: nilai sama, nol depan + NIK 16 digit utuh', () => {
  const aoa = aoaDataSiswa([contoh])
  assert.equal(aoa[0].length, 117)
  assert.equal(aoa[1][HEADER_SISWA.indexOf('NISN')], 'NISN')
  const hasil = parseSiswa(aoa, 'SMK')
  assert.deepEqual(hasil.kolomTakDikenal, [])
  assert.equal(hasil.baris.length, 1)
  const b = hasil.baris[0]
  assert.equal(b.status, 'siap', b.alasan)
  assert.equal(b.data.nis, '0000001')
  assert.equal(b.data.nisn, '0012345678')
  assert.equal(b.data.nik, '3216000000000001')
  assert.equal(b.data.noKk, '3216000000000002')
  assert.equal(b.data.rt, '001')
  assert.equal(b.data.postalCode, '17610')
  assert.equal(b.data.birthDate, '2010-03-14')
  assert.equal(b.data.fatherBirthDate, '1980-01-02')
  assert.equal(b.data.phone, '081234567890')
  assert.equal(b.data.distanceKm, 2.5)
  assert.equal(b.data.spmbMajor, 'Teknik Komputer & Jaringan')
  assert.equal(b.data.raportTtd, 'ibu')
  assert.equal(b.data.rfidUid, 'E280-1170-0000-021B')
  // Kolom export-saja tidak ikut diimpor.
  assert.equal(b.hadir.includes('id'), false)
  assert.equal(b.hadir.includes('spmbRegistrationId'), false)
  assert.equal(b.data.id, undefined)
  // Ringkasan dokumen hanya kunci yang ada berkasnya.
  assert.equal(barisSiswaExcel(contoh)[HEADER_SISWA.indexOf('DokumenSPMB')], 'kk, akta')
})

await cek('CSV lama 51 kolom tetap terbaca (koma dan titik koma)', () => {
  const header = 'NIS,NISN,NIK,NoKK,Nama,Gender,Jenjang,Kelas,Jurusan,TempatLahir,TanggalLahir,Agama,Alamat,RT,RW,Kelurahan,Kecamatan,Kota,JenisTinggal,Transportasi,NoHPSiswa,NamaAyah,NIKAyah,TahunLahirAyah,PendidikanAyah,PekerjaanAyah,PenghasilanAyah,NoHPAyah,NamaIbu,NIKIbu,TahunLahirIbu,PendidikanIbu,PekerjaanIbu,PenghasilanIbu,NoHPIbu,SekolahAsal,NoIjazah,AnakKe,JmlSaudara,TinggiBadan,BeratBadan,LingkarKepala,JarakKM,Hobi,CitaCita,Status,RFID_UID,Presensi,TahunAngkatan,TanggalMasuk,Catatan'
  const isiCsv = { NIS: '0000002', NISN: '0012345679', Nama: 'SISWA CSV', Gender: 'P', Jenjang: 'SMK', Kelas: 'X TKJ 1', Jurusan: 'TKJ', TempatLahir: 'BEKASI', TanggalLahir: '14/03/2010', Agama: 'Islam', Alamat: 'Jl. Lama', RT: '001', RW: '002', Kelurahan: 'Desa', Kecamatan: 'Kecamatan', Kota: 'Kab. Bekasi', JenisTinggal: 'Bersama orang tua', SekolahAsal: 'SMP LAMA', AnakKe: '1', JmlSaudara: '2', TinggiBadan: '160', BeratBadan: '50', LingkarKepala: '54', JarakKM: '"1,5"', Hobi: 'Membaca', CitaCita: 'Guru', Status: 'Aktif', Presensi: '100', TahunAngkatan: '2026/2027' }
  const baris = header.split(',').map(h => isiCsv[h] || '').join(',')
  const hasil = parseSiswaCsv(header + '\n' + baris, 'SMK')
  assert.equal(hasil.baris[0].status, 'siap', hasil.baris[0].alasan)
  assert.equal(hasil.baris[0].data.nisn, '0012345679')
  assert.equal(hasil.baris[0].data.entryYear, '2026')
  assert.equal(hasil.baris[0].data.distanceKm, 1.5)
  const titikKoma = parseSiswaCsv('Nama;NISN;Gender;Kelas\nSISWA TITIK KOMA;0012345680;L;X TKJ 1', 'SMK')
  assert.equal(titikKoma.baris[0].status, 'siap', titikKoma.baris[0].alasan)
})

await cek('sel kosong tidak menghapus data lama (merge), termasuk RFID dan status', () => {
  const lama = { name: 'SISWA LAMA', nisn: '0012345678', province: 'Jawa Barat', rfidUid: 'UID-LAMA', status: 'Aktif', religion: 'Islam', fatherPhone: '081200000000' }
  const hasil = parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({ Nama: 'SISWA LAMA', NISN: '0012345678', Gender: 'L', NoHPAyah: '081299999999' }[h] || ''))
  ], 'SMK')
  const b = hasil.baris[0]
  assert.equal(b.status, 'siap', b.alasan)
  assert.deepEqual(b.hadir.sort(), ['fatherPhone', 'gender', 'name', 'nisn'])
  const gabungan = gabungImporSiswa(lama, b.data, b.hadir)
  assert.equal(gabungan.province, 'Jawa Barat')
  assert.equal(gabungan.rfidUid, 'UID-LAMA')
  assert.equal(gabungan.status, 'Aktif')
  assert.equal(gabungan.fatherPhone, '081299999999')
})

await cek('kolom tak dikenal dilaporkan, bukan diabaikan diam-diam', () => {
  const hasil = parseSiswa([
    [...HEADER_SISWA, 'KolomAnehTU'],
    [...HEADER_SISWA.map(h => ({ Nama: 'SISWA A', NISN: '0012345681', Gender: 'P' }[h] || '')), 'isi']
  ], 'SMK')
  assert.deepEqual(hasil.kolomTakDikenal, ['KolomAnehTU'])
  assert.equal(hasil.baris[0].status, 'siap')
})

await cek('jurusan pilihan SPMB final 3 + remap lama; jurusan rombel lama diperingatkan', () => {
  const buat = (jurusanSpmb, jurusanRombel = 'TKJ') => parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({
      Nama: 'SISWA J', NISN: '0012345682', Gender: 'L', Kelas: 'X', Jurusan: jurusanRombel,
      JurusanPilihanSPMB: jurusanSpmb
    }[h] || ''))
  ], 'SMK').baris[0]
  assert.equal(buat('AKL').data.spmbMajor, 'Akuntansi dan Keuangan Lembaga')
  assert.equal(buat('OTKP').data.spmbMajor, 'Akuntansi dan Keuangan Lembaga')
  assert.equal(buat('TKR').data.spmbMajor, 'Teknik dan Bisnis Sepeda Motor')
  assert.equal(buat('Desain Komunikasi Visual').data.spmbMajor, 'Teknik Komputer & Jaringan')
  assert.equal(buat('MM').status, 'gagal')
  const rombelLama = buat('TKJ', 'OTKP')
  assert.equal(rombelLama.status, 'siap')
  assert.ok(rombelLama.peringatan.some(x => x.includes('jurusan lama')))
  assert.equal(rombelLama.data.major, 'OTKP') // tidak diremap diam-diam
})

await cek('enum dan status: alias diterima, Calon Siswa dan nilai asing ditolak', () => {
  const buat = (isi) => parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({ Nama: 'SISWA E', NISN: '0012345683', Gender: 'Perempuan', ...isi }[h] || ''))
  ], 'SMK').baris[0]
  assert.equal(buat({ Gender: 'Perempuan' }).data.gender, 'P')
  assert.equal(buat({ Status: 'Pindah Sekolah' }).data.status, 'Pindah')
  assert.equal(buat({ Status: 'Lulus/Alumni' }).data.status, 'Lulus')
  assert.equal(buat({ Status: 'Calon Siswa' }).status, 'gagal')
  assert.equal(buat({ StatusAnak: 'Kandung' }).data.childStatus, 'Anak Kandung')
  assert.equal(buat({ UkuranBaju: 'XXL' }).data.shirtSize, '2XL')
  assert.equal(buat({ UkuranBaju: '4XL' }).status, 'gagal')
  assert.equal(buat({ SumberWali: 'Sama dengan Ibu' }).data.guardianSource, 'ibu')
  assert.equal(buat({ PenerimaNotifikasi: 'Wali' }).data.notificationRecipient, 'wali')
  assert.equal(buat({ Jenjang: 'SMP' }).status, 'gagal')
})

await cek('validasi digit, HP, email, tanggal, dan anak ke', () => {
  const buat = (isi) => parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({ Nama: 'SISWA V', NISN: '0012345684', Gender: 'L', ...isi }[h] || ''))
  ], 'SMK').baris[0]
  assert.equal(buat({ NISN: '12345' }).status, 'gagal')
  assert.equal(buat({ NIK: '321600000000001' }).status, 'gagal')
  assert.equal(buat({ NPSNSekolahAsal: '2020001' }).status, 'gagal')
  assert.equal(buat({ KodePos: '1761' }).status, 'gagal')
  assert.equal(buat({ NoHPSiswa: '+6281234567890' }).data.phone, '081234567890')
  assert.equal(buat({ NoHPSiswa: '021123456' }).status, 'gagal')
  assert.equal(buat({ EmailSiswa: 'bukan-email' }).status, 'gagal')
  assert.equal(buat({ TanggalLahir: '31/02/2010' }).status, 'gagal')
  assert.equal(buat({ TanggalLahirAyah: '14/03/2020' }).status, 'gagal') // umur ayah tidak masuk akal
  assert.equal(buat({ AnakKe: '3', JmlSaudara: '2' }).status, 'gagal')
  assert.equal(tanggalSelSiswa(40616), '2011-03-14')
  assert.equal(tanggalSelSiswa('14 Maret 2011'), '2011-03-14')
})

await cek('wajib impor ramping: tanpa Nama/NISN/Gender ditolak, sisanya boleh kosong', () => {
  const buat = (isi) => parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => isi[h] || '')
  ], 'SMP').baris[0]
  assert.equal(buat({ Nama: 'SISWA R', NISN: '0012345685', Gender: 'P' }).status, 'siap')
  assert.equal(buat({ NISN: '0012345685', Gender: 'P' }).status, 'gagal')
  assert.equal(buat({ Nama: 'SISWA R', Gender: 'P' }).status, 'gagal')
  assert.equal(buat({ Nama: 'SISWA R', NISN: '0012345685' }).status, 'gagal')
})

await cek('pencocokan impor: NIS patokan dulu, NISN berubah = siswa sama', () => {
  const lama = [
    { id: 'a', nis: '1001', nisn: '0012345678', student_status: 'Aktif' },
    { id: 'b', nis: '1002', nisn: '0012345679', student_status: 'Aktif' },
    { id: 'c', nis: '', nisn: '0012345680', student_status: 'Nonaktif' }
  ]
  // Insiden 26 Des 2026: NIS sama, NISN baru -> baris lama yang sama.
  const ganti = cocokkanImporSiswa({ nis: '1001', nisn: '0099999999' }, lama)
  assert.equal(ganti.jenis, 'cocok')
  assert.equal(ganti.siswa.id, 'a')
  assert.equal(ganti.lewat, 'NIS')
  assert.equal(ganti.nisnBerubah, true)
  // NIS + NISN sama persis.
  const sama = cocokkanImporSiswa({ nis: '1001', nisn: '0012345678' }, lama)
  assert.equal(sama.jenis, 'cocok')
  assert.equal(sama.nisnBerubah, false)
  // NIS kosong / tidak ketemu -> NISN.
  assert.equal(cocokkanImporSiswa({ nis: '', nisn: '0012345679' }, lama).siswa.id, 'b')
  assert.equal(cocokkanImporSiswa({ nis: '7777', nisn: '0012345679' }, lama).lewat, 'NISN')
  // NIS kosong tidak boleh cocok ke siswa ber-NIS kosong.
  assert.equal(cocokkanImporSiswa({ nis: '', nisn: '0012345680' }, lama).lewat, 'NISN')
  // Benar-benar baru.
  assert.equal(cocokkanImporSiswa({ nis: '2001', nisn: '0022345678' }, lama).jenis, 'baru')
})

await cek('pencocokan impor: konflik NIS vs NISN dan NISN jenjang lain ditolak', () => {
  const lama = [
    { id: 'a', nis: '1001', nisn: '0012345678', student_status: 'Aktif' },
    { id: 'b', nis: '1002', nisn: '0012345679', student_status: 'Aktif' }
  ]
  const konflik = cocokkanImporSiswa({ nis: '1001', nisn: '0012345679' }, lama)
  assert.equal(konflik.jenis, 'konflik')
  assert.equal(konflik.siswaNis.id, 'a')
  assert.equal(konflik.siswaNisn.id, 'b')
  // NIS cocok di jenjang ini, NISN baru milik jenjang lain: jangan rebut.
  assert.equal(
    cocokkanImporSiswa({ nis: '1001', nisn: '0055555555' }, lama, ['0055555555']).jenis,
    'nisn-jenjang-lain')
  // Tanpa NIS cocok, NISN jenjang lain juga ditolak (NIS unik per jenjang,
  // jadi NIS sama di jenjang lain bukan siswa ini — pemanggil hanya
  // meneruskan siswa sejenjang).
  assert.equal(
    cocokkanImporSiswa({ nis: '1001', nisn: '0055555555' }, [], ['0055555555']).jenis,
    'nisn-jenjang-lain')
  assert.equal(cocokkanImporSiswa({ nis: '1001', nisn: '0099999999' }, []).jenis, 'baru')
})

await cek('id hadir impor: NISN berubah tetap hadir lewat NIS (tidak Nonaktif)', () => {
  const lama = [
    { id: 'a', nis: '1001', nisn: '0012345678', student_status: 'Aktif' },
    { id: 'b', nis: '1002', nisn: '0012345679', student_status: 'Aktif' }
  ]
  assert.deepEqual(idHadirImporSiswa([{ nis: '1001', nisn: '0099999999' }], lama), ['a'])
  // Baris konflik: kedua siswa hadir, tidak ada yang dinonaktifkan.
  assert.deepEqual(idHadirImporSiswa([{ nis: '1001', nisn: '0012345679' }], lama).sort(), ['a', 'b'])
  assert.deepEqual(idHadirImporSiswa([{ nis: '', nisn: '0099999999' }], lama), [])
})

await cek('round-trip semua 114 kolom impor: tidak ada nilai yang hilang', () => {
  const item = {}
  for (const c of KOLOM_SISWA) {
    if (c.exportSaja) continue
    item[c.kunci] = {
      nisn: '0012345678', nik: '3216000000000001', hp: '081234567890',
      email: 'a@contoh.sch.id', tgl: /father|mother|guardian/.test(c.kunci) ? '1980-01-02' : '2010-03-14',
      angka: c.kunci === 'entryYear' ? '2026' : /BirthYear/.test(c.kunci) ? '1980' : 2,
      desimal: 2.5, gender: 'P', jenjang: 'SMK', status: 'Pindah',
      jurusanSpmb: 'Teknik Komputer & Jaringan', enum: c.pilihan?.[0], yaTidak: false,
      digit: c.kunci === 'nis' ? '0000001' : c.kunci === 'rt' || c.kunci === 'rw' ? '001'
        : /PostalCode|postalCode/.test(c.kunci) ? '17610' : c.kunci === 'prevSchoolNpsn' ? '20200001'
        : c.kunci === 'rfidUid' ? 'E280-1' : '12345'
    }[c.jenis] ?? (c.kunci === 'name' ? 'SISWA DUMMY' : c.kunci === 'className' ? 'X TKJ 1'
      : c.kunci === 'major' ? 'TKJ' : 'Nilai ' + c.kunci)
  }
  item.birthOrder = 1
  item.siblingsCount = 2
  item.attendancePct = 98.5
  const b = parseSiswa(aoaDataSiswa([item]), 'SMK').baris[0]
  assert.equal(b.status, 'siap', b.alasan)
  assert.equal(b.hadir.length, 114)
  for (const c of KOLOM_SISWA.filter(x => !x.exportSaja)) {
    assert.equal(String(b.data[c.kunci]), String(item[c.kunci]), c.judul)
  }
  // SekolahAsalManual=false diekspor "Tidak", bukan kosong (dulu hilang).
  assert.equal(barisSiswaExcel({ prevSchoolManual: false })[HEADER_SISWA.indexOf('SekolahAsalManual')], 'Tidak')
})

await cek('baris gagal validasi tetap membawa identitas NIS/NISN (replace tidak menonaktifkan)', () => {
  const b = parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({ Nama: 'SISWA DUMMY', NIS: '1001', NISN: '0012345678', Gender: 'X' }[h] || ''))
  ], 'SMK').baris[0]
  assert.equal(b.status, 'gagal')
  assert.equal(b.nis, '1001')
  assert.equal(b.nisn, '0012345678')
  assert.equal(b.label, 'SISWA DUMMY')
  const lama = [{ id: 'a', nis: '1001', nisn: '0012345678', student_status: 'Aktif' }]
  assert.deepEqual(idHadirImporSiswa([{ nis: b.nis, nisn: b.nisn }], lama), ['a'])
})

await cek('NIS ganda di file (NISN berbeda) ditolak parser; baris contoh template ditolak', () => {
  const baris = (nama, nisn) => HEADER_SISWA.map(h =>
    ({ Nama: nama, NIS: '1001', NISN: nisn, Gender: 'L' }[h] || ''))
  const hasil = parseSiswa([HEADER_SISWA, baris('SISWA A', '0012345678'), baris('SISWA B', '0012345679')], 'SMK')
  assert.equal(hasil.baris[0].status, 'siap')
  assert.equal(hasil.baris[1].status, 'gagal')
  assert.match(hasil.baris[1].alasan, /NIS 1001 ganda/)
  const contoh = parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({ Nama: 'SISWA CONTOH', NISN: '0000000001', Gender: 'L' }[h] || ''))
  ], 'SMK').baris[0]
  assert.equal(contoh.status, 'gagal')
  assert.match(contoh.alasan, /baris contoh template/)
})

await cek('sel angka Excel: NIK ditolak, NPSN/kode pos/RT nol depan dipulihkan', () => {
  const buat = (isi) => parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({ Nama: 'SISWA DUMMY', NISN: '0012345678', Gender: 'L', ...isi }[h] || ''))
  ], 'SMK').baris[0]
  // NIK 16 digit sebagai angka: digit ke-16 sudah hilang di Excel.
  assert.equal(buat({ NIK: 3216000000000011 }).status, 'gagal')
  assert.equal(buat({ NIK: '3216000000000011' }).status, 'siap')
  assert.equal(buat({ NPSNSekolahAsal: 1234567 }).data.prevSchoolNpsn, '01234567')
  assert.equal(buat({ KodePos: 1234 }).data.postalCode, '01234')
  assert.equal(buat({ RT: 1 }).data.rt, '001')
  assert.equal(buat({ NIS: 1234567890123456 }).status, 'gagal')
})

await cek('gender ketat, status Non-Aktif, desimal ribuan Indonesia, tanggal masuk masa depan', () => {
  const buat = (isi) => parseSiswa([
    HEADER_SISWA,
    HEADER_SISWA.map(h => ({ Nama: 'SISWA DUMMY', NISN: '0012345678', Gender: 'L', ...isi }[h] || ''))
  ], 'SMK').baris[0]
  assert.equal(buat({ Gender: 'Lainnya' }).status, 'gagal')
  assert.equal(buat({ Gender: 'Laki-laki' }).data.gender, 'L')
  assert.equal(buat({ Status: 'Non-Aktif' }).data.status, 'Nonaktif')
  assert.equal(buat({ JarakKM: '1.234,5' }).data.distanceKm, 1234.5)
  assert.equal(buat({ JarakKM: '2,5' }).data.distanceKm, 2.5)
  assert.equal(buat({ TanggalMasuk: '01/01/2099' }).status, 'siap')
  assert.equal(buat({ TanggalLahir: '01/01/2099' }).status, 'gagal')
})

await cek('kolom ganda: nilai pertama dipakai, duplikat rusak tidak menggagalkan baris', () => {
  const hasil = parseSiswa([
    ['Nama', 'NISN', 'Gender', 'NoHPSiswa', 'NoHPSiswa'],
    ['SISWA DUMMY', '0012345678', 'L', '081234567890', 'bukan-nomor']
  ], 'SMK')
  assert.equal(hasil.baris[0].status, 'siap', hasil.baris[0].alasan)
  assert.equal(hasil.baris[0].data.phone, '081234567890')
  assert.ok(hasil.baris[0].peringatan.some(x => x.includes('ganda')))
})

await cek('CSV titik koma + BOM + CRLF + kutip berisi pemisah dan newline', () => {
  const hasil = parseSiswaCsv(
    '\uFEFFNama;NISN;Gender;Alamat;JarakKM\r\n"SISWA; DUMMY";0012345678;L;"Jl. ""Contoh""\nBaris 2";1,5\r\n', 'SMK')
  assert.equal(hasil.baris[0].status, 'siap', hasil.baris[0].alasan)
  assert.equal(hasil.baris[0].data.name, 'SISWA; DUMMY')
  assert.equal(hasil.baris[0].data.address, 'Jl. "Contoh"\nBaris 2')
  assert.equal(hasil.baris[0].data.distanceKm, 1.5)
})

await cek('ambilSemuaHalaman melewati batas 1000 baris PostgREST', async () => {
  const total = 2500
  const ambil = async (dari, sampai) => ({
    data: Array.from({ length: Math.max(0, Math.min(sampai + 1, total) - dari) }, (_, i) => dari + i),
    error: null
  })
  const hasil = await ambilSemuaHalaman(ambil)
  assert.equal(hasil.data.length, total)
  const gagal = await ambilSemuaHalaman(async () => ({ data: null, error: new Error('x') }))
  assert.ok(gagal.error)
})

await cek('uidRfidBentrok: ganda di file dan milik orang lain ditolak, milik sendiri lolos', () => {
  const uidPerNisn = new Map([
    ['0012345678', 'UID-1'], ['0012345679', 'UID-1'],
    ['0012345680', 'UID-2'], ['0012345681', 'UID-3'], ['0012345682', 'UID-4']
  ])
  const pemilik = new Map([
    ['UID-2', { studentId: 'siswa-lain', teacherId: null }],
    ['UID-3', { studentId: null, teacherId: 'guru-1' }],
    ['UID-4', { studentId: 'siswa-sendiri', teacherId: null }]
  ])
  const idPerNisn = new Map([['0012345682', 'siswa-sendiri']])
  const bentrok = uidRfidBentrok(uidPerNisn, pemilik, idPerNisn)
  assert.equal(bentrok.has('0012345678'), false)
  assert.match(bentrok.get('0012345679'), /ganda/)
  assert.match(bentrok.get('0012345680'), /siswa lain/)
  assert.match(bentrok.get('0012345681'), /kartu guru/)
  assert.equal(bentrok.has('0012345682'), false)
})

console.log(`\n${lulus} tes lulus`)
