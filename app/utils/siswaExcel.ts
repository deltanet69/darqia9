// Satu definisi kolom Data Master Siswa untuk template, ekspor, impor, dan
// sync Google Spreadsheet (26 Des 2026). Format file .xlsx mengikuti pola
// SPMB (app/utils/spmbExcel.ts): baris 1 judul bagian, baris 2 nama kolom,
// data mulai baris 3, sheet Petunjuk, kolom digit panjang berformat Teks.
// CSV lama 51 kolom tetap diterima parser (alias header lama dipertahankan).
// Semantik impor = merge: sel kosong / kolom tidak ada TIDAK menghapus data
// lama (termasuk RFID kosong tidak menonaktifkan kartu). Murni tanpa Vue agar
// bisa dipakai browser, server (sync-sheets), dan tes .mjs.

export const SHEET_DATA_SISWA = 'Data Siswa'
const SHEET_PETUNJUK = 'Petunjuk'

export type JenisKolomSiswa =
  | 'teks' | 'digit' | 'nisn' | 'nik' | 'hp' | 'email' | 'tgl' | 'angka'
  | 'desimal' | 'gender' | 'jenjang' | 'status' | 'jurusanSpmb' | 'enum'
  | 'yaTidak' | 'info'

export interface KolomSiswa {
  bagian: string
  judul: string
  kunci: string // kunci StudentItem (useAdminStudents)
  jenis: JenisKolomSiswa
  pilihan?: string[]
  alias?: string[]
  wajibImpor?: boolean
  exportSaja?: boolean
}

const k = (bagian: string, judul: string, kunci: string, jenis: JenisKolomSiswa, extra: Partial<KolomSiswa> = {}): KolomSiswa =>
  ({ bagian, judul, kunci, jenis, ...extra })

const IDENTITAS = 'A. IDENTITAS & PENEMPATAN'
const ALAMAT = 'B. ALAMAT SISWA'
const SEKOLAH = 'C. SEKOLAH ASAL'
const STATUS_BAGIAN = 'G. STATUS, ARSIP & OPERASIONAL'
const INFO = 'H. INFO SISTEM (TIDAK DIIMPOR)'

// Blok ayah/ibu (18 kolom) dan wali (17 kolom inti) berpola sama.
const blokOrtu = (bagian: string, akhiran: string, awal: string): KolomSiswa[] => [
  k(bagian, `Nama${akhiran}`, `${awal}Name`, 'teks', { alias: [`Nama ${akhiran}`] }),
  k(bagian, `Hubungan${akhiran}`, `${awal}Relation`, 'teks'),
  k(bagian, `NIK${akhiran}`, `${awal}Nik`, 'nik', { alias: [`NIK ${akhiran}`] }),
  k(bagian, `NoKK${akhiran}`, `${awal}FamilyCardNumber`, 'nik', { alias: [`No. KK ${akhiran}`, `No KK ${akhiran}`] }),
  k(bagian, `TempatLahir${akhiran}`, `${awal}BirthPlace`, 'teks'),
  k(bagian, `TanggalLahir${akhiran}`, `${awal}BirthDate`, 'tgl'),
  ...(awal === 'guardian' ? [] : [k(bagian, `TahunLahir${akhiran}`, `${awal}BirthYear`, 'angka')]),
  k(bagian, `Pendidikan${akhiran}`, `${awal}Education`, 'teks'),
  k(bagian, `Pekerjaan${akhiran}`, `${awal}Job`, 'teks'),
  k(bagian, `Penghasilan${akhiran}`, `${awal}Income`, 'teks'),
  k(bagian, `NoHP${akhiran}`, `${awal}Phone`, 'hp', { alias: [`WA ${akhiran}`, `HP ${akhiran}`, `No. HP ${akhiran}`] }),
  k(bagian, `Email${akhiran}`, `${awal}Email`, 'email'),
  k(bagian, `Alamat${akhiran}`, `${awal}Address`, 'teks'),
  k(bagian, `Kelurahan${akhiran}`, `${awal}Village`, 'teks'),
  k(bagian, `Kecamatan${akhiran}`, `${awal}District`, 'teks'),
  k(bagian, `Kota${akhiran}`, `${awal}City`, 'teks'),
  k(bagian, `Provinsi${akhiran}`, `${awal}Province`, 'teks'),
  k(bagian, `KodePos${akhiran}`, `${awal}PostalCode`, 'digit')
]

export const KOLOM_SISWA: KolomSiswa[] = [
  // A. Identitas & penempatan (29)
  k(IDENTITAS, 'NIS', 'nis', 'digit'),
  k(IDENTITAS, 'NISN', 'nisn', 'nisn', { wajibImpor: true }),
  k(IDENTITAS, 'NIK', 'nik', 'nik'),
  k(IDENTITAS, 'NoKK', 'noKk', 'nik', { alias: ['No. KK', 'No KK', 'Nomor KK'] }),
  k(IDENTITAS, 'Nama', 'name', 'teks', { wajibImpor: true, alias: ['Nama Lengkap', 'Nama Siswa', 'Name'] }),
  k(IDENTITAS, 'Gender', 'gender', 'gender', { wajibImpor: true, alias: ['JK', 'Jenis Kelamin'] }),
  k(IDENTITAS, 'Jenjang', 'level', 'jenjang'),
  k(IDENTITAS, 'Kelas', 'className', 'teks', { alias: ['Rombel', 'Kelas Program'] }),
  k(IDENTITAS, 'Jurusan', 'major', 'teks', { alias: ['Program Keahlian', 'Jurusan Rombel'] }),
  k(IDENTITAS, 'JurusanPilihanSPMB', 'spmbMajor', 'jurusanSpmb', { alias: ['Jurusan Pilihan SPMB', 'Jurusan SPMB'] }),
  k(IDENTITAS, 'StatusAnak', 'childStatus', 'enum', { pilihan: ['Anak Kandung', 'Anak Tiri'] }),
  k(IDENTITAS, 'UkuranBaju', 'shirtSize', 'enum', { pilihan: ['S', 'M', 'L', 'XL', '2XL', '3XL'] }),
  k(IDENTITAS, 'TempatLahir', 'birthPlace', 'teks'),
  k(IDENTITAS, 'TanggalLahir', 'birthDate', 'tgl'),
  k(IDENTITAS, 'Agama', 'religion', 'teks'),
  k(IDENTITAS, 'AnakKe', 'birthOrder', 'angka', { alias: ['Anak Ke', 'Anak Ke-'] }),
  k(IDENTITAS, 'JmlSaudara', 'siblingsCount', 'angka', { alias: ['Jumlah Saudara'] }),
  k(IDENTITAS, 'EmailSiswa', 'email', 'email', { alias: ['Email Siswa', 'Email'] }),
  k(IDENTITAS, 'NoHPSiswa', 'phone', 'hp', { alias: ['HP Siswa', 'Telepon', 'No. HP Siswa', 'WA Siswa'] }),
  k(IDENTITAS, 'JenisTinggal', 'livingType', 'teks', { alias: ['Tinggal Dengan'] }),
  k(IDENTITAS, 'Transportasi', 'transportation', 'teks'),
  k(IDENTITAS, 'JarakKM', 'distanceKm', 'desimal', { alias: ['Jarak KM', 'Jarak'] }),
  k(IDENTITAS, 'TinggiBadan', 'height', 'desimal'),
  k(IDENTITAS, 'BeratBadan', 'weight', 'desimal'),
  k(IDENTITAS, 'LingkarKepala', 'headCircumference', 'desimal'),
  k(IDENTITAS, 'Hobi', 'hobby', 'teks'),
  k(IDENTITAS, 'CitaCita', 'ambition', 'teks', { alias: ['Cita-Cita', 'Cita Cita'] }),
  k(IDENTITAS, 'TahunAngkatan', 'entryYear', 'angka', { alias: ['Angkatan'] }),
  k(IDENTITAS, 'TanggalMasuk', 'entryDate', 'tgl'),
  // B. Alamat siswa (8)
  k(ALAMAT, 'Alamat', 'address', 'teks', { alias: ['Alamat Lengkap'] }),
  k(ALAMAT, 'RT', 'rt', 'digit'),
  k(ALAMAT, 'RW', 'rw', 'digit'),
  k(ALAMAT, 'Kelurahan', 'village', 'teks', { alias: ['Desa', 'Desa/Kelurahan'] }),
  k(ALAMAT, 'Kecamatan', 'district', 'teks'),
  k(ALAMAT, 'Kota', 'city', 'teks', { alias: ['Kabupaten', 'Kota/Kabupaten', 'Kabupaten/Kota'] }),
  k(ALAMAT, 'Provinsi', 'province', 'teks'),
  k(ALAMAT, 'KodePos', 'postalCode', 'digit', { alias: ['Kode Pos'] }),
  // C. Sekolah asal (13)
  k(SEKOLAH, 'SekolahAsal', 'prevSchool', 'teks', { alias: ['Asal Sekolah', 'Nama Sekolah Asal'] }),
  k(SEKOLAH, 'NPSNSekolahAsal', 'prevSchoolNpsn', 'digit', { alias: ['NPSN Sekolah Asal', 'NPSN'] }),
  k(SEKOLAH, 'NSMSekolahAsal', 'prevSchoolNsm', 'digit', { alias: ['NSM Sekolah Asal', 'NSM'] }),
  k(SEKOLAH, 'JenjangSekolahAsal', 'prevSchoolLevel', 'enum', { pilihan: ['SD', 'MI', 'SMP', 'MTs'] }),
  k(SEKOLAH, 'StatusSekolahAsal', 'prevSchoolStatus', 'enum', { pilihan: ['Negeri', 'Swasta'] }),
  k(SEKOLAH, 'AlamatSekolahAsal', 'prevSchoolAddress', 'teks'),
  k(SEKOLAH, 'KelurahanSekolahAsal', 'prevSchoolVillage', 'teks'),
  k(SEKOLAH, 'KecamatanSekolahAsal', 'prevSchoolDistrict', 'teks'),
  k(SEKOLAH, 'KotaSekolahAsal', 'prevSchoolCity', 'teks'),
  k(SEKOLAH, 'ProvinsiSekolahAsal', 'prevSchoolProvince', 'teks'),
  k(SEKOLAH, 'KodePosSekolahAsal', 'prevSchoolPostalCode', 'digit'),
  k(SEKOLAH, 'SekolahAsalManual', 'prevSchoolManual', 'yaTidak'),
  k(SEKOLAH, 'NoIjazah', 'prevDiplomaNo', 'digit', { alias: ['Nomor Seri Ijazah', 'No. Ijazah'] }),
  // D. Ayah (18), E. Ibu (18)
  ...blokOrtu('D. AYAH', 'Ayah', 'father'),
  ...blokOrtu('E. IBU', 'Ibu', 'mother'),
  // F. Wali (19): 17 inti + sumber wali + penerima notifikasi
  ...blokOrtu('F. WALI', 'Wali', 'guardian'),
  k('F. WALI', 'SumberWali', 'guardianSource', 'enum', { pilihan: ['ayah', 'ibu', 'lain'] }),
  k('F. WALI', 'PenerimaNotifikasi', 'notificationRecipient', 'enum', { pilihan: ['ayah', 'ibu', 'wali'] }),
  // G. Status, arsip & operasional (9)
  k(STATUS_BAGIAN, 'Status', 'status', 'status', { alias: ['Status Siswa'] }),
  k(STATUS_BAGIAN, 'TanggalStatus', 'statusDate', 'tgl'),
  k(STATUS_BAGIAN, 'AlasanStatus', 'statusReason', 'teks'),
  k(STATUS_BAGIAN, 'SekolahTujuanPindah', 'transferSchool', 'teks'),
  k(STATUS_BAGIAN, 'NomorSuratPindah', 'transferLetterNo', 'teks'),
  k(STATUS_BAGIAN, 'TTDOrangTuaRapor', 'raportTtd', 'enum', { pilihan: ['ayah', 'ibu', 'wali'] }),
  k(STATUS_BAGIAN, 'RFID_UID', 'rfidUid', 'digit', { alias: ['RFID', 'UID'] }),
  k(STATUS_BAGIAN, 'Presensi', 'attendancePct', 'desimal', { alias: ['Kehadiran'] }),
  k(STATUS_BAGIAN, 'Catatan', 'notes', 'teks'),
  // H. Info sistem (3, export-saja — parser mengabaikan)
  k(INFO, 'IDSiswa', 'id', 'info', { exportSaja: true }),
  k(INFO, 'IDPendaftaranSPMB', 'spmbRegistrationId', 'info', { exportSaja: true }),
  k(INFO, 'DokumenSPMB', 'documentsSummary', 'info', { exportSaja: true })
]

export const KOLOM_IMPOR_SISWA = KOLOM_SISWA.filter(c => !c.exportSaja)
export const HEADER_SISWA = KOLOM_SISWA.map(c => c.judul)

// Jurusan pilihan SPMB SMK final 3 (24 Des 2026): nilai kanonis nama panjang
// mengikuti SPMB/SQL 0188; singkatan dan jurusan lama diterima lalu diremap.
export const JURUSAN_SPMB_KANON: Record<string, string> = {
  akl: 'Akuntansi dan Keuangan Lembaga',
  'akuntansi dan keuangan lembaga': 'Akuntansi dan Keuangan Lembaga',
  otkp: 'Akuntansi dan Keuangan Lembaga',
  'otomatisasi dan tata kelola perkantoran': 'Akuntansi dan Keuangan Lembaga',
  tbsm: 'Teknik dan Bisnis Sepeda Motor',
  'teknik dan bisnis sepeda motor': 'Teknik dan Bisnis Sepeda Motor',
  tkr: 'Teknik dan Bisnis Sepeda Motor',
  'teknik kendaraan ringan': 'Teknik dan Bisnis Sepeda Motor',
  tkj: 'Teknik Komputer & Jaringan',
  'teknik komputer & jaringan': 'Teknik Komputer & Jaringan',
  'teknik komputer dan jaringan': 'Teknik Komputer & Jaringan',
  dkv: 'Teknik Komputer & Jaringan',
  'desain komunikasi visual': 'Teknik Komputer & Jaringan'
}
export const JURUSAN_ROMBEL_LAMA = ['OTKP', 'TKR', 'DKV', 'MM']

const bersih = (v: unknown) => String(v ?? '').trim()
const pad2 = (n: number) => String(n).padStart(2, '0')
const isoKeHbt = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.split('-').reverse().join('/') : iso)
const normHeader = (v: unknown) => bersih(v).toLowerCase().replace(/[^a-z0-9]/g, '')

const BULAN = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']
/** Sel tanggal: serial Excel, HH/BB/TTTT, TTTT-BB-HH, atau "14 Maret 2011". Kosong = ''; tidak valid = null. */
export function tanggalSelSiswa(v: unknown): string | null {
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 1) return null
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000)
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
  }
  const t = bersih(v).toLowerCase()
  if (!t) return ''
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  let [th, bl, hr] = m ? [+m[1]!, +m[2]!, +m[3]!] : [0, 0, 0]
  if (!m && (m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [hr, bl, th] = [+m[1]!, +m[2]!, +m[3]!]
  if (!m && (m = t.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/))) [hr, bl, th] = [+m[1]!, BULAN.indexOf(m[2]!) + 1, +m[3]!]
  if (!m || bl < 1 || bl > 12 || hr < 1 || hr > 31) return null
  const d = new Date(Date.UTC(th, bl - 1, hr))
  return d.getUTCDate() === hr ? `${th}-${pad2(bl)}-${pad2(hr)}` : null
}

// Angka yang diketik tanpa format teks kehilangan nol depan; pulihkan untuk
// NISN (10 digit). NIK/No KK 16 digit yang sudah jadi angka di Excel tidak
// bisa dipulihkan (presisi 15 digit) — ditolak agar TU memperbaiki formatnya.
const digitSel = (v: unknown, panjang = 0) => {
  if (typeof v !== 'number') return bersih(v).replace(/[\s.-]/g, '')
  const d = String(Math.round(v))
  return panjang && d.length >= panjang - 2 && d.length < panjang ? d.padStart(panjang, '0') : d
}
// Sel angka Excel hanya menyimpan 15 digit signifikan: NIK/No KK 16 digit
// yang terlanjur jadi angka sudah kehilangan digit terakhir dan tidak bisa
// dipulihkan — wajib ditolak, bukan diterima diam-diam dengan nilai rusak.
const angkaKehilanganPresisi = (v: unknown) => typeof v === 'number' && Math.abs(v) >= 1e15
const hpSel = (v: unknown) => {
  const d = digitSel(v).replace(/^\+?62/, '0')
  return /^8\d/.test(d) ? `0${d}` : d
}

export interface BarisImporSiswa {
  baris: number
  label: string
  /** Identitas mentah dari file, tetap ada walau baris gagal validasi —
   *  mode replace memakainya agar siswa yang hadir di file (tetapi barisnya
   *  ditolak) tidak ikut dinonaktifkan. */
  nis: string
  nisn: string
  status: 'siap' | 'gagal' | 'dilewati'
  alasan: string
  /** Nilai terisi dari file, kunci StudentItem. Sel kosong tidak masuk. */
  data: Record<string, unknown> | null
  /** Kunci yang hadir & terisi di file — dasar semantik merge. */
  hadir: string[]
  peringatan: string[]
}
export interface HasilParseSiswa {
  baris: BarisImporSiswa[]
  kolomTakDikenal: string[]
}

function bacaSel(v: unknown, c: KolomSiswa, grade: 'SMP' | 'SMK'): { nilai: unknown } | { galat: string } {
  const t = bersih(v)
  switch (c.jenis) {
    case 'nisn': { const d = digitSel(v, 10); return /^\d{10}$/.test(d) ? { nilai: d } : { galat: 'harus tepat 10 digit angka' } }
    case 'nik': {
      if (typeof v === 'number') return { galat: 'terbaca sebagai angka, digit ke-16 hilang di Excel — format kolom sebagai Teks lalu ketik ulang' }
      const d = digitSel(v)
      return /^\d{16}$/.test(d) ? { nilai: d } : { galat: 'harus tepat 16 digit angka (format kolom Teks)' }
    }
    case 'digit': {
      // NIS/No. ijazah/UID RFID bisa mengandung huruf/tanda: simpan apa adanya.
      if (['nis', 'prevDiplomaNo', 'rfidUid'].includes(c.kunci)) {
        return angkaKehilanganPresisi(v)
          ? { galat: 'terbaca sebagai angka panjang, digitnya hilang di Excel — format kolom sebagai Teks lalu ketik ulang' }
          : { nilai: t }
      }
      const d = digitSel(v)
      // Sel angka kehilangan nol depan: pulihkan seperti NISN.
      if (c.kunci === 'prevSchoolNpsn') { const x = digitSel(v, 8); return /^\d{8}$/.test(x) ? { nilai: x } : { galat: 'NPSN harus tepat 8 digit' } }
      if (c.kunci.endsWith('PostalCode') || c.kunci === 'postalCode') { const x = digitSel(v, 5); return /^\d{5}$/.test(x) ? { nilai: x } : { galat: 'kode pos harus tepat 5 digit' } }
      if (c.kunci === 'rt' || c.kunci === 'rw') { const x = digitSel(v, 3); return /^\d{1,3}$/.test(x) ? { nilai: x } : { galat: 'RT/RW hanya boleh angka' } }
      return d ? { nilai: d } : { galat: 'hanya boleh angka' }
    }
    case 'hp': { const d = hpSel(v); return /^08\d{7,12}$/.test(d) ? { nilai: d } : { galat: 'tidak valid (awali 08)' } }
    case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) ? { nilai: t.toLowerCase() } : { galat: 'format email tidak valid' }
    case 'tgl': {
      const d = tanggalSelSiswa(v)
      if (!d) return { galat: 'tidak valid, gunakan HH/BB/TTTT' }
      const lahir = Date.parse(d)
      // TanggalMasuk/TanggalStatus boleh direncanakan ke depan; tanggal lahir tidak.
      if (/birthDate$/i.test(c.kunci) && lahir > Date.now()) return { galat: 'tanggal lahir tidak boleh di masa depan' }
      if (/^(father|mother|guardian)BirthDate$/.test(c.kunci)) {
        const umur = (Date.now() - lahir) / 31557600000
        if (umur < 15 || umur > 110) return { galat: 'umur harus 15-110 tahun' }
      }
      return { nilai: d }
    }
    case 'angka': {
      const th = t.match(/^(\d{4})/)
      if (c.kunci === 'entryYear' && th) return { nilai: th[1] }
      return /^\d{1,4}$/.test(t) ? { nilai: Number(t) } : { galat: 'harus angka' }
    }
    case 'desimal': {
      // Locale Indonesia: 1.234,5 = 1234.5; 2,5 = 2.5; 2.5 tetap 2.5.
      const normal = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(',', '.')
      const n = typeof v === 'number' ? v : Number(normal)
      if (!Number.isFinite(n) || n < 0) return { galat: 'harus angka' }
      if (c.kunci === 'attendancePct' && n > 100) return { galat: 'presensi maksimal 100' }
      return { nilai: n }
    }
    case 'gender': return /^(l|laki-laki|laki)$/i.test(t) ? { nilai: 'L' } : /^(p|perempuan)$/i.test(t) ? { nilai: 'P' } : { galat: 'isi L atau P' }
    case 'jenjang': {
      const x = t.toUpperCase()
      if (x !== 'SMP' && x !== 'SMK') return { galat: 'isi SMP atau SMK' }
      return x === grade ? { nilai: x } : { galat: `jenjang file ${x}, halaman ini ${grade}` }
    }
    case 'status': {
      const peta: Record<string, string> = {
        aktif: 'Aktif', nonaktif: 'Nonaktif', 'non-aktif': 'Nonaktif', 'tidak aktif': 'Nonaktif',
        pindah: 'Pindah', 'pindah sekolah': 'Pindah',
        lulus: 'Lulus', 'lulus/alumni': 'Lulus', alumni: 'Lulus'
      }
      const x = peta[t.toLowerCase()]
      if (/calon/i.test(t)) return { galat: 'Calon Siswa SPMB tidak diimpor lewat Data Siswa' }
      return x ? { nilai: x } : { galat: `"${t}" tidak dikenal (Aktif/Nonaktif/Pindah/Lulus)` }
    }
    case 'jurusanSpmb': {
      const x = JURUSAN_SPMB_KANON[t.toLowerCase()]
      return x ? { nilai: x } : { galat: `"${t}" tidak dikenal, jurusan pilihan SPMB hanya AKL/TBSM/TKJ` }
    }
    case 'enum': {
      const longgar: Record<string, string> = {
        kandung: 'Anak Kandung', tiri: 'Anak Tiri', xxl: '2XL',
        'sama dengan ayah': 'ayah', 'sama dengan ibu': 'ibu', 'orang lain': 'lain', mts: 'MTs'
      }
      const x = (c.pilihan || []).find(p => p.toLowerCase() === t.toLowerCase()) || longgar[t.toLowerCase()]
      return x && (c.pilihan || []).includes(x) ? { nilai: x } : { galat: `"${t}" tidak dikenal, pilihan: ${(c.pilihan || []).join('/')}` }
    }
    case 'yaTidak': return /^(ya|y|true|1)$/i.test(t) ? { nilai: true } : /^(tidak|t|false|0)$/i.test(t) ? { nilai: false } : { galat: 'isi Ya atau Tidak' }
    default: return { nilai: t }
  }
}

/**
 * Parser murni baris file (xlsx baris bagian+judul, atau CSV lama baris judul
 * saja) -> baris siap/gagal. Hanya sel terisi yang masuk `data`/`hadir`.
 */
export function parseSiswa(aoa: unknown[][], grade: 'SMP' | 'SMK'): HasilParseSiswa {
  const cocokJudul = (baris: unknown[]) => {
    const peta = new Map<string, KolomSiswa>()
    for (const c of KOLOM_SISWA) {
      peta.set(normHeader(c.judul), c)
      for (const a of c.alias || []) peta.set(normHeader(a), c)
    }
    return (baris || []).map(v => peta.get(normHeader(v)) || null)
  }
  // Format baru: baris 2 judul. Format lama CSV: baris 1 judul.
  const baris2 = cocokJudul(aoa[1] || [])
  const pakaiBaris2 = baris2.some(c => c?.kunci === 'nisn') && baris2.some(c => c?.kunci === 'name')
  const headerIdx = pakaiBaris2 ? 1 : 0
  const kolomPerPosisi = pakaiBaris2 ? baris2 : cocokJudul(aoa[0] || [])
  const judulMentah = (aoa[headerIdx] || []).map(bersih)
  if (!kolomPerPosisi.some(c => c?.kunci === 'nisn') || !kolomPerPosisi.some(c => c?.kunci === 'name')) {
    throw new Error('Kolom Nama dan NISN tidak ditemukan. Gunakan template Excel resmi terbaru.')
  }
  const kolomTakDikenal = judulMentah.filter((j, i) => j && !kolomPerPosisi[i])
  const terlihat = new Set<string>()
  const terlihatNis = new Set<string>()
  const hasil: BarisImporSiswa[] = []
  aoa.slice(headerIdx + 1).forEach((sel, i) => {
    const baris = headerIdx + i + 2
    const data: Record<string, unknown> = {}
    const hadir: string[] = []
    const peringatan: string[] = []
    let galat = ''
    // Identitas mentah dicatat sebelum validasi kolom lain, supaya baris
    // gagal pun tetap dikenal kehadirannya oleh mode replace.
    let nisMentah = ''
    let nisnMentah = ''
    let namaMentah = ''
    kolomPerPosisi.forEach((c, pos) => {
      if (!c || c.exportSaja) return
      const mentah = sel[pos]
      if (c.kunci === 'nis' && !nisMentah) nisMentah = bersih(mentah)
      if (c.kunci === 'nisn' && !nisnMentah) nisnMentah = digitSel(mentah, 10)
      if (c.kunci === 'name' && !namaMentah) namaMentah = bersih(mentah)
      if (galat || !bersih(mentah)) return
      if (hadir.includes(c.kunci)) {
        peringatan.push(`Kolom ${c.judul} ganda, nilai pertama dipakai dan sisanya diabaikan.`)
        return
      }
      const b = bacaSel(mentah, c, grade)
      if ('galat' in b) { galat = `${c.judul}: ${b.galat}.`; return }
      data[c.kunci] = b.nilai
      hadir.push(c.kunci)
    })
    if (!hadir.length && !galat) return // baris kosong
    const label = bersih(data.name) || namaMentah || nisnMentah || '(tanpa nama)'
    const gagal = (alasan: string) => hasil.push({
      baris, label, nis: nisMentah, nisn: nisnMentah, status: 'gagal', alasan, data: null, hadir, peringatan
    })
    if (galat) return gagal(galat)
    if (!bersih(data.name)) return gagal('Nama wajib diisi.')
    if (!bersih(data.nisn)) return gagal('NISN wajib diisi (tepat 10 digit).')
    if (!data.gender) return gagal('Gender wajib diisi (L/P).')
    if (bersih(data.name).toUpperCase() === 'SISWA CONTOH' && String(data.nisn) === '0000000001') {
      return gagal('ini baris contoh template, hapus baris ini sebelum impor.')
    }
    if (terlihat.has(String(data.nisn))) return gagal(`NISN ${data.nisn} ganda di dalam file.`)
    terlihat.add(String(data.nisn))
    if (bersih(data.nis) && terlihatNis.has(bersih(data.nis))) {
      return gagal(`NIS ${data.nis} ganda di dalam file (NISN berbeda). Periksa NIS kedua baris.`)
    }
    if (bersih(data.nis)) terlihatNis.add(bersih(data.nis))
    if (data.birthOrder && data.siblingsCount && Number(data.birthOrder) > Number(data.siblingsCount)) {
      return gagal('AnakKe tidak boleh lebih besar dari JmlSaudara.')
    }
    if (data.prevSchoolManual === true && !bersih(data.prevSchoolAddress)) {
      peringatan.push('SekolahAsalManual=Ya tetapi AlamatSekolahAsal kosong (wajib master).')
    }
    const jurusanRombel = bersih(data.major).toUpperCase()
    if (JURUSAN_ROMBEL_LAMA.includes(jurusanRombel)) {
      peringatan.push(`Jurusan rombel "${data.major}" adalah jurusan lama; tidak diremap otomatis, periksa rombelnya.`)
    }
    hasil.push({
      baris, label, nis: bersih(data.nis), nisn: bersih(data.nisn),
      status: 'siap', alasan: '', data, hadir, peringatan
    })
  })
  return { baris: hasil, kolomTakDikenal }
}

/** CSV lama (koma atau titik koma locale Indonesia) -> parseSiswa. */
export function parseSiswaCsv(teks: string, grade: 'SMP' | 'SMK'): HasilParseSiswa {
  const bersihTeks = teks.replace(/^\uFEFF/, '')
  const barisPertama = bersihTeks.split(/\r?\n/)[0] || ''
  const pemisah = (barisPertama.match(/;/g) || []).length > (barisPertama.match(/,/g) || []).length ? ';' : ','
  const aoa: string[][] = []
  let sel = '', baris: string[] = [], dalamKutip = false
  for (let i = 0; i < bersihTeks.length; i++) {
    const ch = bersihTeks[i]!
    if (dalamKutip) {
      if (ch === '"') {
        if (bersihTeks[i + 1] === '"') { sel += '"'; i++ } else dalamKutip = false
      } else sel += ch
    } else if (ch === '"') dalamKutip = true
    else if (ch === pemisah) { baris.push(sel); sel = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && bersihTeks[i + 1] === '\n') i++
      baris.push(sel); sel = ''; aoa.push(baris); baris = []
    } else sel += ch
  }
  if (sel || baris.length) { baris.push(sel); aoa.push(baris) }
  return parseSiswa(aoa, grade)
}

/**
 * Merge impor: hanya kunci yang hadir & terisi di file yang menimpa data
 * lama. Sel kosong tidak menghapus apa pun. Murni untuk tes + importStudents.
 */
export function gabungImporSiswa<T extends Record<string, unknown>>(lama: T, baru: Record<string, unknown>, hadir: string[]): T {
  const hasil: Record<string, unknown> = { ...lama }
  for (const kunci of hadir) {
    const v = baru[kunci]
    if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) continue
    hasil[kunci] = v
  }
  return hasil as T
}

export interface SiswaLamaImpor {
  id: string
  nis?: unknown
  nisn?: unknown
  student_status?: unknown
}

export type HasilCocokImporSiswa =
  | { jenis: 'baru' }
  | { jenis: 'cocok', siswa: SiswaLamaImpor, lewat: 'NIS' | 'NISN', nisnBerubah: boolean }
  | { jenis: 'konflik', siswaNis: SiswaLamaImpor, siswaNisn: SiswaLamaImpor }
  | { jenis: 'nisn-jenjang-lain' }

/**
 * Pencocokan baris impor ke siswa lama (insiden 26 Des 2026: NISN berubah,
 * patokan harus NIS). Urutan: NIS dulu — NIS sama di jenjang yang sama =
 * siswa yang sama, NISN di file memperbarui NISN lama pada baris (id) yang
 * sama sehingga relasi nilai/kehadiran/keuangan tidak berpindah. NIS kosong
 * atau tidak ketemu -> cocokkan NISN. NIS dan NISN menunjuk dua siswa
 * berbeda = konflik, baris wajib ditolak (jangan menebak). NIK bukan patokan
 * pencocokan (hanya dicek ganda oleh pemanggil).
 * `siswaSejenjang` WAJIB hanya siswa jenjang halaman ini: NIS unik per
 * jenjang (index students_grade_nis_unique, migrasi 0012), NIS yang sama di
 * jenjang lain adalah siswa lain. NISN unik lintas jenjang, jadi NISN milik
 * jenjang lain dilaporkan terpisah. Perbandingan persis sesudah trim (nol di
 * depan NIS berarti, tidak dinormalisasi).
 */
export function cocokkanImporSiswa(
  baris: { nis?: unknown, nisn?: unknown },
  siswaSejenjang: SiswaLamaImpor[],
  nisnJenjangLain: Iterable<string> = []
): HasilCocokImporSiswa {
  const nis = bersih(baris.nis)
  const nisn = bersih(baris.nisn)
  const siswaNis = nis ? siswaSejenjang.find(s => bersih(s.nis) === nis) : undefined
  const siswaNisn = nisn ? siswaSejenjang.find(s => bersih(s.nisn) === nisn) : undefined
  if (siswaNis && siswaNisn && siswaNis.id !== siswaNisn.id) {
    return { jenis: 'konflik', siswaNis, siswaNisn }
  }
  if (siswaNis) {
    // NISN baru milik siswa jenjang lain juga konflik: jangan rebut NISN itu.
    if (nisn && bersih(siswaNis.nisn) !== nisn && new Set(nisnJenjangLain).has(nisn)) {
      return { jenis: 'nisn-jenjang-lain' }
    }
    return { jenis: 'cocok', siswa: siswaNis, lewat: 'NIS', nisnBerubah: !!nisn && bersih(siswaNis.nisn) !== nisn }
  }
  if (siswaNisn) return { jenis: 'cocok', siswa: siswaNisn, lewat: 'NISN', nisnBerubah: false }
  if (nisn && new Set(nisnJenjangLain).has(nisn)) return { jenis: 'nisn-jenjang-lain' }
  return { jenis: 'baru' }
}

/**
 * Id siswa lama yang barisnya hadir di file (lewat NIS maupun NISN, termasuk
 * baris konflik = kedua siswanya hadir). Dipakai mode replace agar siswa
 * yang NISN-nya berubah tidak ikut dinonaktifkan hanya karena NISN lamanya
 * absen dari file.
 */
export function idHadirImporSiswa(
  baris: Array<{ nis?: unknown, nisn?: unknown }>,
  siswaSejenjang: SiswaLamaImpor[]
): string[] {
  const perNis = new Map(siswaSejenjang.filter(s => bersih(s.nis)).map(s => [bersih(s.nis), s.id]))
  const perNisn = new Map(siswaSejenjang.filter(s => bersih(s.nisn)).map(s => [bersih(s.nisn), s.id]))
  const hasil = new Set<string>()
  for (const b of baris) {
    const idNis = bersih(b.nis) ? perNis.get(bersih(b.nis)) : undefined
    const idNisn = bersih(b.nisn) ? perNisn.get(bersih(b.nisn)) : undefined
    if (idNis) hasil.add(idNis)
    if (idNisn) hasil.add(idNisn)
  }
  return [...hasil]
}

/**
 * Ambil semua halaman query PostgREST (batas bawaan 1000 baris per request).
 * Tanpa ini pencocokan impor diam-diam buta terhadap siswa di luar 1000
 * baris pertama begitu total siswa dua jenjang melewati batas itu.
 */
export async function ambilSemuaHalaman<T>(
  ambil: (dari: number, sampai: number) => Promise<{ data: T[] | null, error: unknown }>,
  ukuran = 1000
): Promise<{ data: T[], error: unknown }> {
  const semua: T[] = []
  for (let dari = 0; ; dari += ukuran) {
    const hasil = await ambil(dari, dari + ukuran - 1)
    if (hasil.error) return { data: [], error: hasil.error }
    semua.push(...(hasil.data ?? []))
    if ((hasil.data?.length ?? 0) < ukuran) break
  }
  return { data: semua, error: null }
}

/**
 * UID RFID di file yang tidak boleh dipasang: ganda di dalam file, atau
 * sudah milik siswa/guru lain. Memasang paksa (upsert onConflict uid)
 * mencabut kartu pemilik lama diam-diam.
 */
export function uidRfidBentrok(
  uidPerNisn: Map<string, string>,
  pemilikUid: Map<string, { studentId: string | null, teacherId: string | null }>,
  idPerNisn: Map<string, string>
): Map<string, string> {
  const hasil = new Map<string, string>()
  const uidTerlihat = new Map<string, string>()
  for (const [nisn, uid] of uidPerNisn) {
    const pertama = uidTerlihat.get(uid)
    if (pertama && pertama !== nisn) {
      hasil.set(nisn, `UID RFID ${uid} ganda di dalam file (juga untuk NISN ${pertama}), kartu tidak dipasang.`)
      continue
    }
    uidTerlihat.set(uid, nisn)
    const pemilik = pemilikUid.get(uid)
    if (pemilik && pemilik.studentId !== idPerNisn.get(nisn)) {
      hasil.set(nisn, pemilik.teacherId
        ? `UID RFID ${uid} sudah dipakai kartu guru, kartu tidak dipasang.`
        : `UID RFID ${uid} sudah dipakai siswa lain, kartu tidak dipasang.`)
    }
  }
  return hasil
}

/** Nilai tampilan satu siswa sejajar KOLOM_SISWA (tanggal HH/BB/TTTT). */
export function barisSiswaExcel(item: Record<string, any>): string[] {
  return KOLOM_SISWA.map((c) => {
    if (c.kunci === 'documentsSummary') {
      const dok = item.documents && typeof item.documents === 'object' ? item.documents : {}
      return Object.keys(dok).filter(x => bersih(dok[x])).join(', ')
    }
    const v = item[c.kunci]
    if (v === null || v === undefined) return ''
    if (c.jenis === 'tgl') return isoKeHbt(bersih(v))
    if (c.jenis === 'yaTidak') return v ? 'Ya' : 'Tidak'
    return bersih(v)
  })
}

export const aoaDataSiswa = (items: Array<Record<string, any>>): string[][] => [
  KOLOM_SISWA.map(c => c.bagian),
  HEADER_SISWA,
  ...items.map(barisSiswaExcel)
]

const JENIS_TEKS: JenisKolomSiswa[] = ['digit', 'nisn', 'nik', 'hp', 'info']

/** Baca file .xlsx (sheet Data Siswa) atau .csv lama. */
export async function bacaFileSiswa(file: File, grade: 'SMP' | 'SMK'): Promise<HasilParseSiswa> {
  const nama = file.name.toLowerCase()
  if (nama.endsWith('.csv')) return parseSiswaCsv(await file.text(), grade)
  if (!nama.endsWith('.xlsx')) throw new Error('Gunakan file Excel .xlsx dari template (atau CSV lama).')
  const XLSX = await import('xlsx')
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
  const ws = wb.Sheets[SHEET_DATA_SISWA] || wb.Sheets[wb.SheetNames[0]!]
  if (!ws) throw new Error(`Sheet "${SHEET_DATA_SISWA}" tidak ditemukan. Gunakan template resmi.`)
  return parseSiswa(XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' }), grade)
}

/**
 * Tulis .xlsx template/ekspor. Baris contoh dummy hanya bila pemanggil
 * meneruskannya eksplisit (template); ekspor tanpa siswa menghasilkan
 * header saja, bukan siswa contoh yang bisa ikut terimpor. Kolom digit
 * panjang berformat Teks sampai baris 500.
 */
export async function unduhExcelSiswa(namaFile: string, grade: 'SMP' | 'SMK', items: Array<Record<string, any>>) {
  const XLSX = await import('xlsx')
  const wb = XLSX.utils.book_new()
  const data = items
  const ws = XLSX.utils.aoa_to_sheet(aoaDataSiswa(data))
  const akhir = Math.max(data.length + 1, 500)
  KOLOM_SISWA.forEach((c, col) => {
    if (!JENIS_TEKS.includes(c.jenis)) return
    for (let r = 2; r <= akhir; r++) {
      const ref = XLSX.utils.encode_cell({ r, c: col })
      ws[ref] = { ...(ws[ref] || { t: 's', v: '' }), z: '@' }
    }
  })
  ws['!merges'] = []
  KOLOM_SISWA.forEach((c, i) => {
    if (i > 0 && KOLOM_SISWA[i - 1]!.bagian === c.bagian) return
    let j = i
    while (KOLOM_SISWA[j + 1]?.bagian === c.bagian) j++
    if (j > i) ws['!merges']!.push({ s: { r: 0, c: i }, e: { r: 0, c: j } })
  })
  ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: akhir, c: KOLOM_SISWA.length - 1 } })
  ws['!cols'] = KOLOM_SISWA.map(c => ({ wch: Math.max(14, c.judul.length + 2) }))
  ws['!freeze'] = { xSplit: 0, ySplit: 2 }
  XLSX.utils.book_append_sheet(wb, ws, SHEET_DATA_SISWA)

  const petunjuk = XLSX.utils.aoa_to_sheet([
    [`Petunjuk impor Data Master Siswa ${grade}`],
    [],
    ['1. Data diisi mulai baris 3. Baris 1 adalah judul bagian, baris 2 nama kolom. Jangan ubah kedua baris ini. Baris SISWA CONTOH pada template wajib dihapus sebelum impor.'],
    ['2. Wajib diisi per baris: Nama, NISN (tepat 10 digit), Gender (L/P). Kolom lain boleh menyusul; kelengkapan data master dikejar lewat Portal Orang Tua.'],
    ['3. Pencocokan siswa lama memakai NIS lebih dulu (NIS sama = siswa sama, NISN baru memperbarui NISN lama), baru NISN bila NIS kosong/tidak ketemu. NIS dan NISN yang menunjuk dua siswa berbeda ditolak. Mode Perbarui (Replace): sel kosong TIDAK menghapus data lama, hanya sel terisi yang diterapkan. RFID kosong tidak menonaktifkan kartu.'],
    ['4. Kolom NIS, NISN, NIK, No. KK, NPSN/NSM, RT/RW, kode pos, dan No. HP berformat Teks agar angka 0 di depan dan digit ke-16 tidak hilang. Jangan ubah formatnya menjadi Angka.'],
    ['5. Tanggal ditulis HH/BB/TTTT, misalnya 14/03/2011.'],
    ['6. JurusanPilihanSPMB hanya AKL, TBSM, atau TKJ (nama panjang juga diterima; OTKP/TKR/DKV lama otomatis dipindah ke penggantinya). Kolom Jurusan adalah jurusan rombel siswa.'],
    ['7. Status: Aktif, Nonaktif, Pindah, atau Lulus. Kosong = Aktif untuk siswa baru dan tidak mengubah status siswa lama. Mengubah status lewat impor hanya bisa dilakukan Superadmin/Admin TU dan wajib mengisi TanggalStatus + AlasanStatus.'],
    ['8. Kelas yang belum ada di sistem dibuat otomatis dari kolom Kelas + Jurusan. Periksa ejaan nama kelas sebelum impor.'],
    ['9. Kolom INFO SISTEM (IDSiswa, IDPendaftaranSPMB, DokumenSPMB) hanya untuk ekspor/audit dan tidak ikut diimpor.'],
    ['10. File CSV lama tetap bisa diimpor, tetapi template resmi sekarang Excel .xlsx ini.'],
    [],
    ['Pilihan StatusAnak'], ['Anak Kandung'], ['Anak Tiri'],
    [], ['Pilihan UkuranBaju'], ['S'], ['M'], ['L'], ['XL'], ['2XL'], ['3XL'],
    [], ['Pilihan JurusanPilihanSPMB'], ['AKL'], ['TBSM'], ['TKJ'],
    [], ['Pilihan SumberWali / PenerimaNotifikasi / TTDOrangTuaRapor'], ['ayah'], ['ibu'], ['wali (SumberWali juga: lain)']
  ])
  petunjuk['!cols'] = [{ wch: 120 }]
  XLSX.utils.book_append_sheet(wb, petunjuk, SHEET_PETUNJUK)
  XLSX.writeFile(wb, namaFile)
}
