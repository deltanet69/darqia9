// Konfigurasi field form Edit Data Induk Siswa (tab Data Orang Tua).
// Opsi sama persis dengan formulir SPMB; datalist bebas ketik agar nilai lama tetap tampil apa adanya.
export const pendidikanOptions = ['SD', 'SMP', 'SMA/SMK', 'D3', 'S1', 'S2', 'S3']
export const pekerjaanOptions = ['Karyawan Swasta', 'Karyawan BUMN', 'ASN', 'PNS', 'Guru/Dosen', 'Wirausaha', 'Wiraswasta', 'Ibu Rumah Tangga']
export const penghasilanOptions = ['Tidak berpenghasilan — < Rp2.000.000', 'Rp2.000.000 — Rp5.000.000', 'Rp5.000.000 — Rp10.000.000', 'Rp10.000.000 — Rp20.000.000', 'Di atas Rp20.000.000']
export const parentGroups = [
  {
    title: 'A. Data Ayah Kandung', color: 'text-blue-600',
    fields: [
      { key: 'fatherName', label: 'Nama Lengkap', full: true, placeholder: 'cth: H. RIDWAN KAMIL' },
      { key: 'fatherNik', label: 'NIK Ayah (16 Digit)', mono: true, placeholder: 'cth: 3216021405800001' },
      { key: 'fatherBirthYear', label: 'Tahun Lahir Ayah', mono: true, placeholder: 'cth: 1980' },
      { key: 'fatherPhone', label: 'No. HP / WA (untuk notifikasi)', mono: true, placeholder: 'cth: 082210823033' },
      { key: 'fatherEmail', label: 'Email Aktif (untuk notifikasi)', type: 'email', placeholder: 'cth: nama@email.com' },
      { key: 'fatherEducation', label: 'Pendidikan Terakhir', list: 'pendidikan-ortu', placeholder: 'Pilih atau ketik pendidikan' },
      { key: 'fatherJob', label: 'Pekerjaan', list: 'pekerjaan-ortu', placeholder: 'Pilih atau ketik pekerjaan' },
      { key: 'fatherIncome', label: 'Penghasilan', full: true, list: 'penghasilan-ortu', placeholder: 'Pilih atau ketik penghasilan' }
    ]
  },
  {
    title: 'B. Data Ibu Kandung', color: 'text-pink-600',
    fields: [
      { key: 'motherName', label: 'Nama Lengkap', full: true, placeholder: 'cth: NURJANAH' },
      { key: 'motherNik', label: 'NIK Ibu (16 Digit)', mono: true, placeholder: 'cth: 3216024711820001' },
      { key: 'motherBirthYear', label: 'Tahun Lahir Ibu', mono: true, placeholder: 'cth: 1982' },
      { key: 'motherPhone', label: 'No. HP / WA (untuk notifikasi)', mono: true, placeholder: 'cth: 082210823033' },
      { key: 'motherEmail', label: 'Email Aktif (untuk notifikasi)', type: 'email', placeholder: 'cth: nama@email.com' },
      { key: 'motherEducation', label: 'Pendidikan Terakhir', list: 'pendidikan-ortu', placeholder: 'Pilih atau ketik pendidikan' },
      { key: 'motherJob', label: 'Pekerjaan', list: 'pekerjaan-ortu', placeholder: 'Pilih atau ketik pekerjaan' },
      { key: 'motherIncome', label: 'Penghasilan', full: true, list: 'penghasilan-ortu', placeholder: 'Pilih atau ketik penghasilan' }
    ]
  }
] as const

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
