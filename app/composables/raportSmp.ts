// Aturan & data raport khusus SMP IT BCA (sumber: Raport SMP 9.2 ver. 21,5 & Format Nilai IPA ASTS).
// Hitungan umum (nilai Agenda, peringkat, ringkasan) ada di raportCore.ts.
import type { KelompokRapor, RaportMapel } from './raportCore.ts'
import { KATEGORI_PER_JENJANG } from './mapelKategori.ts'

const MULOK = 'Kelompok Muatan Lokal'
const KEUNGGULAN = 'Muatan Keunggulan'
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI']

// Ketentuan nilai per tingkat & semester [KKM, nilai tertinggi, nilai terendah] (tabel Ketentuan Nilai, Format Nilai SMP).
export const KETENTUAN_SMP: Record<number, [number, number, number][]> = {
  7: [[75, 85, 72], [76, 85, 73]],
  8: [[77, 88, 74], [78, 91, 75]],
  9: [[79, 95, 76], [80, 95, 77]]
}

// Kalimat "naik ke kelas ..." (tab Leger SMP); kelas 9 = lulus.
export const TINGKAT_BERIKUT_SMP: Record<number, string | null> = { 7: '8 (Delapan)', 8: '9 (Sembilan)', 9: null }

/** Ekskul wajib SMP: kolom tetap di leger & baris pertama Pengembangan Diri. */
export const PRAMUKA = 'Pramuka'

/** Tabel Kelompok Kokurikuler (di bawah tabel nilai): deskripsi kualitatif per kegiatan, diisi wali kelas di Leger (0129). */
export const KOKURIKULER_SMP = ['Unggul Bahasa', 'ICT', 'Tahfidz'] as const

// Pramuka & slot "Ekskul" terjadwal seperti mapel, tetapi dinilai di kolom Ekskul.
export const BUKAN_MAPEL_SMP = /^\s*(pramuka|ekskul)\s*$/i

/** Tahfidz & Unggul Bahasa (Keunggulan + tambahan Muatan Lokal) dicetak di IV Kelompok Muatan Lokal seperti raport Excel. */
export const kategoriMapelSmp = (kategori: string, kategoriTambahan?: string) =>
  kategoriTambahan === MULOK ? MULOK : kategori

/** "Seni dan Prakarya" jadi dua baris Seni Budaya & Prakarya bernilai sama, ikut dijumlah dua kali (Leger Excel kolom K & L). */
export const pecahMapelSmp = (m: RaportMapel): RaportMapel[] =>
  /^seni dan prakarya$/i.test(m.mapel.trim()) ? [{ ...m, mapel: 'Seni Budaya' }, { ...m, mapel: 'Prakarya' }] : [m]

// Urutan mapel sesuai tab Data Guru / Leger raport SMP.
const URUTAN_MAPEL_SMP = [
  'Pendidikan Agama Islam', 'Pendidikan Pancasila', 'Bahasa Indonesia', 'Bahasa Inggris', 'Matematika',
  'Seni Budaya', 'Prakarya', 'Ilmu Pengetahuan Alam', 'Ilmu Pengetahuan Sosial', 'Pendidikan Jasmani',
  'Teknologi Informasi dan Komunikasi', 'ICT',
  'Ubudiyah', 'Tahsin', 'Tahfidz', 'Unggul Office', 'Unggul Bahasa'
].map(n => n.toLowerCase().replace(/[^a-z0-9]/g, ''))

const rankMapel = (nama: string) => {
  const k = nama.toLowerCase().replace(/[^a-z0-9]/g, '')
  const i = URUTAN_MAPEL_SMP.indexOf(k)
  const j = i >= 0 ? i : URUTAN_MAPEL_SMP.findIndex(u => k.includes(u))
  return j >= 0 ? j : URUTAN_MAPEL_SMP.length
}

/**
 * Susunan raport SMP: judul "I. MUATAN NASIONAL", III Muatan Unggulan selalu ada ("-" bila rombel tanpa mapel unggulan),
 * IV Kelompok Muatan Lokal bernomor biasa, lalu baris "Mulok***)" bernomor tanpa nilai.
 */
export function kelompokRaporSmp(semua: RaportMapel[]): KelompokRapor[] {
  if (!semua.length) return []
  const mapel = [...semua].sort((a, b) => rankMapel(a.mapel) - rankMapel(b.mapel))
  const dasar = KATEGORI_PER_JENJANG.SMP.filter(k => k !== MULOK) as string[]
  const lain = [...new Set(mapel.map(m => m.kategori))].filter(k => k !== MULOK && !dasar.includes(k))
  let no = 0
  const hasil = [...dasar, ...lain, MULOK]
    .map(k => ({ k, isi: mapel.filter(m => m.kategori === k) }))
    .filter(g => g.isi.length || g.k === KEUNGGULAN)
    .map((g, i): KelompokRapor => ({
      judul: `${ROMAWI[i]}. ${g.k === KEUNGGULAN ? 'MUATAN UNGGULAN' : g.k.toUpperCase()}`,
      baris: g.isi.length ? g.isi.map(m => ({ no: String(++no), nama: m.mapel, m })) : [{ no: '', nama: '-', m: null }]
    }))
  hasil[hasil.length - 1]!.baris.push({ no: String(++no), nama: 'Mulok***)', m: null })
  return hasil
}
