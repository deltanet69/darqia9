// Aturan & data raport khusus SMK IT Attaqwa 9 (sumber: Master Data / Raport SMK ver. 21,5 & file nilai mapel SMK).
// Hitungan umum (nilai Agenda, peringkat, ringkasan) ada di raportCore.ts.
import type { KelompokRapor, RaportMapel } from './raportCore.ts'
import { KATEGORI_PER_JENJANG } from './mapelKategori.ts'

/** Kategori Mulok di Master Mapel; mapel jadwal berkategori ini tidak dipakai raport SMK (diganti MULOK_SMK). */
export const MULOK = 'Kelompok Muatan Lokal'
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI']

// Ketentuan nilai per tingkat & semester [KKM, nilai tertinggi, nilai terendah] (file nilai mapel SMK).
export const KETENTUAN_SMK: Record<number, [number, number, number][]> = {
  10: [[75, 85, 72], [77, 85, 74]],
  11: [[80, 88, 77], [82, 91, 79]],
  12: [[85, 95, 82], [87, 95, 84]]
}

// Kalimat "naik ke kelas ..." (tab Legger SMK); kelas XII = lulus.
export const TINGKAT_BERIKUT_SMK: Record<number, string | null> = { 10: 'XI (Sebelas)', 11: 'XII (Dua Belas)', 12: null }

/** Ekskul wajib SMK: kolom tetap di leger & baris pertama Pengembangan Diri. */
export const MUHADOROH = 'Muhadoroh'

// Muhadoroh terjadwal seperti mapel, tetapi dinilai di kolom Ekskul.
export const BUKAN_MAPEL_SMK = /muhad\w*roh/i

/** Id kolom Ujian Praktik di leger/raport (bukan buku Agenda). */
export const UJIAN_PRAKTIK = 'ujian-praktik'

/** Label tampil Ujian Praktik: mapel praktik terpilih per rombel (0178) masuk
 *  nama baris/kolom, mis. "Ujian Praktik (Bahasa Indonesia)"; belum dipilih polos. */
export const labelUjianPraktik = (mapelPraktik?: string | null): string =>
  mapelPraktik ? `Ujian Praktik (${mapelPraktik})` : 'Ujian Praktik'

/** Mapel induk Produktif per jurusan SMK, nama persis Master Mapel
 *  (label lama AK/TSM). classes.major bisa "AKL"/"AK"/"TKJ 2"/"TBSM"/"TSM";
 *  bila major kosong, jurusan dibaca dari nama rombel (mis. "XII TSM"). */
export const namaProduktifJurusan = (jurusan?: string | null, namaKelas?: string | null): string | null => {
  const token = `${jurusan ?? ''} ${namaKelas ?? ''}`.toUpperCase().split(/[^A-Z]+/).filter(Boolean)
  if (token.includes('TKJ')) return 'Produktif TKJ'
  if (token.includes('TBSM') || token.includes('TSM')) return 'Produktif TSM'
  if (token.includes('AKL') || token.includes('AK')) return 'Produktif AK'
  return null
}

/** Opsi pemilih mapel Ujian Praktik SMK: induk Produktif jurusan rombel
 *  selalu ikut, walau tidak ada di jadwal tampil (induk disembunyikan demi
 *  sub mapel Produktif). Hanya jurusan rombel itu, tanpa duplikat, urut nama. */
export function tambahOpsiProduktifPraktik(
  opsi: Record<string, { id: string; nama: string }[]>,
  kelas: { id: string; name: string; major?: string | null }[],
  subjek: { id: string; name: string; grade?: string | null }[]
): Record<string, { id: string; nama: string }[]> {
  const hasil: Record<string, { id: string; nama: string }[]> = {}
  for (const [kelasId, daftar] of Object.entries(opsi)) hasil[kelasId] = [...daftar]
  for (const k of kelas) {
    const nama = namaProduktifJurusan(k.major, k.name)
    if (!nama) continue
    const induk = subjek.find(s => s.name.trim().toLowerCase() === nama.toLowerCase() && (!s.grade || s.grade === 'SMK'))
    if (!induk) continue
    const daftar = hasil[k.id] ??= []
    if (!daftar.some(o => o.id === induk.id || o.nama.trim().toLowerCase() === nama.toLowerCase())) {
      daftar.push({ id: induk.id, nama: induk.name })
    }
    daftar.sort((a, b) => a.nama.localeCompare(b.nama))
  }
  return hasil
}

/** Baris Ujian Praktik SMP+SMK (raport_ujian_praktik, 0128) di II Muatan
 *  Kewilayahan; mapel praktik dipilih per rombel di Leger (0178), nilai manual. */
export const barisUjianPraktik = (kkm: number, nilai: number | null, mapelPraktik?: string | null): RaportMapel => ({
  bukuId: UJIAN_PRAKTIK, mapel: labelUjianPraktik(mapelPraktik), kategori: 'Muatan Kewilayahan', guru: '', kkm, mode: 'akhir',
  hadir: 0, pertemuan: 0, kehadiran: 0, tugas: null, jumlahTugas: 0, pts: null, pas: null,
  nilaiAsli: null, nilaiOtomatis: null, manual: nilai !== null, nilai, kurang: '', predikat: '', ujianPraktik: true
})

// Mulok SMK sesuai tab rapor Master Data (urutan a-d), diisi manual di Leger (raport_mulok, 0131).
export const MULOK_SMK = ["Tahsin Qur'an", "Tahfidz Qur'an", 'Unggul Bahasa', 'Praktik Ibadah']

export const barisMulok = (mapel: string, kkm: number, nilai: number | null): RaportMapel => ({
  bukuId: `mulok:${mapel}`, mapel, kategori: MULOK, guru: '', kkm, mode: 'akhir',
  hadir: 0, pertemuan: 0, kehadiran: 0, tugas: null, jumlahTugas: 0, pts: null, pas: null,
  nilaiAsli: null, nilaiOtomatis: null, manual: nilai !== null, nilai, kurang: '', predikat: '', mulok: true
})

// Urutan mapel sesuai tab Mata Pelajaran / Legger Master Data SMK (semua tingkat & jurusan).
// Mulok dicocokkan per kata kunci; mapel yang tidak ada di daftar menyusul dengan urutan semula.
const URUTAN_MAPEL_SMK = [
  'Pendidikan Agama Islam dan Budi Pekerti', 'Pendidikan Pancasila', 'Bahasa Indonesia',
  'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'Sejarah Indonesia', 'Kewirausahaan', 'Seni dan Prakarya',
  'Matematika', 'Bahasa Inggris', 'Projek IPAS', 'Ujian Praktik',
  'Gambar Teknik Otomotif', 'Sistem Komputer', 'Akuntansi Dasar', 'Pemeliharaan Mesin Sepeda Motor',
  'Administrasi Infrastruktur Jaringan', 'Praktikum Akuntansi Perusahaan Jasa dan Dagang',
  'Teknologi Jaringan Berbasis Luas', 'Praktikum Akuntansi Perusahaan Jasa, Dagang dan Manufaktur',
  'Teknologi Dasar Otomotif', 'Komputer dan Jaringan Dasar', 'Ekonomi Bisnis', 'Pemeliharaan Sasis Sepeda Motor',
  'Akuntansi Keuangan', 'Administrasi Sistem Jaringan', 'Pekerjaan Dasar Teknik Otomotif', 'Dasar - dasar Kejuruan',
  'Administrasi Umum', 'Pemeliharaan Kelistrikan Sepeda Motor', 'Administrasi Pajak', 'Teknologi Layanan Jaringan',
  'Perbankan Dasar', 'Praktikum Akuntansi Lembaga/Instansi Pemerintah', 'Pengelolaan Bengkel Sepeda Motor',
  'Spreadsheet', 'Komputer Akuntansi', 'Etika Profesi',
  ...MULOK_SMK
].map(n => n.toLowerCase().replace(/[^a-z0-9]/g, ''))

const rankMapel = (nama: string) => {
  // Label terpilih "Ujian Praktik (Bahasa Indonesia)" tetap di posisi Ujian
  // Praktik, bukan ikut nama mapel di dalam kurung.
  if (/^ujian praktik\b/i.test(nama.trim())) return URUTAN_MAPEL_SMK.indexOf('ujianpraktik')
  const k = nama.toLowerCase().replace(/[^a-z0-9]/g, '')
  const i = URUTAN_MAPEL_SMK.indexOf(k)
  const j = i >= 0 ? i : URUTAN_MAPEL_SMK.findIndex(u => k.includes(u))
  return j >= 0 ? j : URUTAN_MAPEL_SMK.length
}

/** Susunan raport SMK: judul "I MUATAN NASIONAL", Mulok di kelompok sendiri "IV MUATAN LOKAL" (tiap Mulok bernomor lanjutan). */
export function kelompokRaporSmk(semua: RaportMapel[]): KelompokRapor[] {
  const mapel = [...semua].sort((a, b) => rankMapel(a.mapel) - rankMapel(b.mapel))
  const urut: string[] = KATEGORI_PER_JENJANG.SMK.filter(k => k !== MULOK)
  const lain = [...new Set(mapel.map(m => m.kategori))].filter(k => k !== MULOK && !urut.includes(k))
  let no = 0
  const hasil = [...urut, ...lain]
    .map(k => ({ k, isi: mapel.filter(m => m.kategori === k) }))
    .filter(g => g.isi.length)
    .map((g, i): KelompokRapor => ({
      judul: `${ROMAWI[i]} ${g.k.toUpperCase()}`,
      baris: g.isi.map(m => ({ no: String(++no), nama: m.mapel, m }))
    }))
  const mulok = mapel.filter(m => m.kategori === MULOK)
  if (mulok.length) {
    hasil.push({
      judul: `${ROMAWI[hasil.length]} MUATAN LOKAL`,
      baris: mulok.map(m => ({ no: String(++no), nama: m.mapel, m }))
    })
  }
  return hasil
}
