import type { StudentItem } from '~/composables/useAdminStudents'

// Konfigurasi field form Edit Data Induk Siswa (tab Data Orang Tua).
// Opsi sama persis dengan formulir SPMB; datalist bebas ketik agar nilai lama tetap tampil apa adanya.
export const pendidikanOptions = ['SD', 'SMP', 'SMA/SMK', 'D3', 'S1', 'S2', 'S3']
export const pekerjaanOptions = ['Karyawan Swasta', 'Karyawan BUMN', 'ASN', 'PNS', 'Guru/Dosen', 'Wirausaha', 'Wiraswasta', 'Ibu Rumah Tangga']
export const statusAnakOptions = ['Anak Kandung', 'Anak Tiri']
export const ukuranBajuOptions = ['S', 'M', 'L', 'XL', '2XL', '3XL']
export const penghasilanOptions = ['Tidak berpenghasilan — < Rp2.000.000', 'Rp2.000.000 — Rp5.000.000', 'Rp5.000.000 — Rp10.000.000', 'Rp10.000.000 — Rp20.000.000', 'Di atas Rp20.000.000']
// Field blok ayah/ibu/wali (0164): hubungan, No. KK, TTL lengkap, alamat+wilayah
// ikut tampil/edit; datalist bebas ketik agar nilai lama tetap apa adanya.
interface BlokField { key: keyof StudentItem, label: string, full?: boolean, mono?: boolean, type?: string, list?: string, placeholder?: string }
const blokFields = (awal: string, sebutan: string, hubungan: string[]): BlokField[] => ([
  { key: `${awal}Name`, label: 'Nama Lengkap', full: true, placeholder: 'cth: H. RIDWAN KAMIL' },
  { key: `${awal}Relation`, label: 'Hubungan dengan Siswa', list: `hubungan-${awal}`, placeholder: hubungan[0] },
  { key: `${awal}Nik`, label: `NIK ${sebutan} (16 Digit)`, mono: true, placeholder: 'cth: 3216021405800001' },
  { key: `${awal}FamilyCardNumber`, label: `No. KK ${sebutan} (16 Digit)`, mono: true, placeholder: 'cth: 3216021203090001' },
  { key: `${awal}BirthPlace`, label: `Tempat Lahir ${sebutan}`, placeholder: 'cth: BEKASI' },
  { key: `${awal}BirthDate`, label: `Tanggal Lahir ${sebutan}`, type: 'date' },
  { key: `${awal}BirthYear`, label: `Tahun Lahir ${sebutan}`, mono: true, placeholder: 'cth: 1980' },
  { key: `${awal}Phone`, label: 'No. HP / WA (untuk notifikasi)', mono: true, placeholder: 'cth: 082210823033' },
  { key: `${awal}Email`, label: 'Email Aktif (untuk notifikasi)', type: 'email', placeholder: 'cth: nama@email.com' },
  { key: `${awal}Education`, label: 'Pendidikan Terakhir', list: 'pendidikan-ortu', placeholder: 'Pilih atau ketik pendidikan' },
  { key: `${awal}Job`, label: 'Pekerjaan', list: 'pekerjaan-ortu', placeholder: 'Pilih atau ketik pekerjaan' },
  { key: `${awal}Income`, label: 'Penghasilan', full: true, list: 'penghasilan-ortu', placeholder: 'Pilih atau ketik penghasilan' },
  { key: `${awal}Address`, label: `Alamat ${sebutan} (jalan/nomor rumah)`, full: true, placeholder: 'cth: Jl. Ujung Harapan No. 10' },
  { key: `${awal}Village`, label: 'Desa/Kelurahan', placeholder: 'cth: Bahagia' },
  { key: `${awal}District`, label: 'Kecamatan', placeholder: 'cth: Babelan' },
  { key: `${awal}City`, label: 'Kabupaten/Kota', placeholder: 'cth: Kab. Bekasi' },
  { key: `${awal}Province`, label: 'Provinsi', placeholder: 'cth: Jawa Barat' },
  { key: `${awal}PostalCode`, label: 'Kode Pos', mono: true, placeholder: 'cth: 17610' }
] as BlokField[])
export const hubunganOptions: Record<string, string[]> = {
  father: ['Ayah Kandung', 'Ayah Tiri'],
  mother: ['Ibu Kandung', 'Ibu Tiri'],
  guardian: ['Kakek', 'Nenek', 'Paman', 'Bibi', 'Kakak', 'Saudara Lainnya', 'Lainnya']
}
export const parentGroups = [
  { title: 'A. Data Ayah', color: 'text-blue-600', fields: blokFields('father', 'Ayah', hubunganOptions.father) },
  { title: 'B. Data Ibu', color: 'text-pink-600', fields: blokFields('mother', 'Ibu', hubunganOptions.mother) },
  // Wali hanya terisi bila wali bukan ayah/ibu (guardian_*); kosong = tidak ada wali terpisah.
  { title: 'C. Data Wali (bila bukan ayah/ibu)', color: 'text-emerald-600', fields: blokFields('guardian', 'Wali', hubunganOptions.guardian).filter(f => f.key !== 'guardianBirthYear') }
]

export const sekolahAsalFields: BlokField[] = [
  { key: 'prevSchoolNsm', label: 'NSM Sekolah Asal', mono: true, placeholder: 'cth: 121200000001' },
  { key: 'prevSchoolLevel', label: 'Jenjang Sekolah Asal', placeholder: 'cth: SMP / MTs / SD / MI' },
  { key: 'prevSchoolStatus', label: 'Status Sekolah Asal', placeholder: 'Negeri / Swasta' },
  { key: 'prevSchoolVillage', label: 'Desa/Kelurahan Sekolah Asal', placeholder: 'cth: Bahagia' },
  { key: 'prevSchoolDistrict', label: 'Kecamatan Sekolah Asal', placeholder: 'cth: Babelan' },
  { key: 'prevSchoolCity', label: 'Kabupaten/Kota Sekolah Asal', placeholder: 'cth: Kab. Bekasi' },
  { key: 'prevSchoolProvince', label: 'Provinsi Sekolah Asal', placeholder: 'cth: Jawa Barat' },
  { key: 'prevSchoolPostalCode', label: 'Kode Pos Sekolah Asal', mono: true, placeholder: 'cth: 17610' }
]

export const studentFormSections = [
  { id: 'pribadi', label: '1. Biodata & Alamat' },
  { id: 'ortu', label: '2. Data Orang Tua' },
  { id: 'akademik', label: '3. Akademik & Asal Sekolah' },
  { id: 'fisik', label: '4. Fisik & Lainnya' }
] as const

// Tahun angkatan dari tingkat rombel + tahun ajaran berjalan (mulai Juli).
export const tahunAngkatanOtomatis = (grade: string, kelas?: string) => {
  const kini = new Date()
  const taMulai = kini.getMonth() >= 6 ? kini.getFullYear() : kini.getFullYear() - 1
  const tingkat = /^(XII|12)\b/.test(kelas || '') ? 12 : /^(XI|11)\b/.test(kelas || '') ? 11 : /^(X|10)\b/.test(kelas || '') ? 10
    : /^(IX|9)\b/.test(kelas || '') ? 9 : /^(VIII|8)\b/.test(kelas || '') ? 8 : /^(VII|7)\b/.test(kelas || '') ? 7 : 0
  const dasar = grade === 'SMK' ? 10 : 7
  return String(tingkat >= dasar ? taMulai - (tingkat - dasar) : taMulai)
}

// classes.major di data nyata berisi varian rombel ("TKJ 2", "AK", "TSM"),
// sedangkan opsi dropdown jurusan memakai kode resmi (TKJ/AKL/TBSM).
// Normalisasi agar jurusan tampil; fallback turunkan dari nama rombel.
export const normalisasiJurusan = (nilai?: string, namaKelas?: string): string => {
  const peta: Record<string, string> = {
    TKJ: 'TKJ', AK: 'AKL', AKL: 'AKL', TSM: 'TBSM', TBSM: 'TBSM',
    OTKP: 'OTKP', DKV: 'DKV', TKR: 'TKR', MM: 'DKV'
  }
  const dari = (teks?: string) => {
    const m = (teks || '').toUpperCase().match(/\b(TKJ|AKL|AK|TBSM|TSM|OTKP|DKV|TKR|MM)\b/)
    return m ? peta[m[1]] : ''
  }
  return dari(nilai) || dari(namaKelas)
}
