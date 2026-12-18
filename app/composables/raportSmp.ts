// Aturan & data raport khusus SMP IT BCA (sumber: Raport SMP 9.2 ver. 21,5 & Format Nilai IPA ASTS).
// Hitungan umum (nilai Agenda, peringkat, ringkasan) ada di raportCore.ts.
import type { KelompokRapor, RaportMapel } from './raportCore.ts'
import { KATEGORI_PER_JENJANG } from './mapelKategori.ts'

const MULOK = 'Kelompok Muatan Lokal'
const KEUNGGULAN = 'Muatan Keunggulan'

// Mapel III. MUATAN UNGGULAN raport SMP sesuai Master Raport SMP (Excel) urutan 12-16:
// mulok + kokurikuler jadi mata pelajaran bernilai angka, bukan tabel deskripsi terpisah.
// MAPEL_UNGGULAN_SMP = nama TAMPIL persis Excel (rapor, leger layar, cetak leger);
// nama master database tidak diubah (Agenda tetap "Yanbu'a Tahsin Al-Qur'an").
// Pencocokan subjek ke buku Agenda/nilai/manual tetap per kata kunci + bukuId,
// jadi label tampil boleh beda dari nama master tanpa memutus pencocokan.
export const MAPEL_UNGGULAN_SMP = ['Ubudiyah', "Tahsin Al-Qur'an", "Tahfidz Al-Qur'an", 'Unggul Office', 'Unggul Bahasa'] as const
const KATA_KUNCI_UNGGULAN_SMP = ['ubudiyah', 'tahsin', 'tahfidz', 'unggul office', 'unggul bahasa']
export const adalahMapelUnggulanSmp = (nama: string) =>
  KATA_KUNCI_UNGGULAN_SMP.some(k => nama.toLowerCase().includes(k))
/** Nama tampil Excel mapel unggulan SMP dari nama master; nama lain dikembalikan apa adanya. */
export const namaTampilUnggulanSmp = (nama: string): string => {
  const i = KATA_KUNCI_UNGGULAN_SMP.findIndex(k => nama.toLowerCase().includes(k))
  return i >= 0 ? MAPEL_UNGGULAN_SMP[i]! : nama
}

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

// Pramuka & slot "Ekskul" terjadwal seperti mapel, tetapi dinilai di kolom Ekskul.
export const BUKAN_MAPEL_SMP = /^\s*(pramuka|ekskul)\s*$/i

/** Mulok SMP masuk III. MUATAN UNGGULAN (18 Des 2026): kategori Muatan Lokal
 *  (termasuk tambahan Tahfidz Al-Qur'an & Unggul Bahasa) digabung ke Muatan Keunggulan. */
export const kategoriMapelSmp = (kategori: string, kategoriTambahan?: string) =>
  kategori === MULOK || kategoriTambahan === MULOK ? KEUNGGULAN : kategori

/** "Seni dan Prakarya" jadi dua baris Seni Budaya & Prakarya bernilai sama, ikut dijumlah dua kali (Leger Excel kolom K & L). */
export const pecahMapelSmp = (m: RaportMapel): RaportMapel[] =>
  /^seni dan prakarya$/i.test(m.mapel.trim()) ? [{ ...m, mapel: 'Seni Budaya' }, { ...m, mapel: 'Prakarya' }] : [m]

// Urutan mapel sesuai tab Data Guru / Leger raport SMP. Tahsin/Tahfidz per kata
// kunci agar nama master "Yanbu'a Tahsin Al-Qur'an" tetap urutan 13.
const URUTAN_MAPEL_SMP = [
  'Pendidikan Agama Islam', 'Pendidikan Pancasila', 'Bahasa Indonesia', 'Bahasa Inggris', 'Matematika',
  'Seni Budaya', 'Prakarya', 'Ilmu Pengetahuan Alam', 'Ilmu Pengetahuan Sosial', 'Pendidikan Jasmani',
  'Teknologi Informasi dan Komunikasi',
  'Ubudiyah', 'Tahsin', 'Tahfidz', 'Unggul Office', 'Unggul Bahasa', 'ICT'
].map(n => n.toLowerCase().replace(/[^a-z0-9]/g, ''))

const rankMapel = (nama: string) => {
  const k = nama.toLowerCase().replace(/[^a-z0-9]/g, '')
  const i = URUTAN_MAPEL_SMP.indexOf(k)
  const j = i >= 0 ? i : URUTAN_MAPEL_SMP.findIndex(u => k.includes(u))
  return j >= 0 ? j : URUTAN_MAPEL_SMP.length
}

/**
 * Susunan raport SMP sesuai Master Raport SMP (Excel): I Muatan Nasional,
 * II Muatan Kewilayahan, III. MUATAN UNGGULAN (mulok + kokurikuler sebagai
 * mapel 12-16 persis Excel: Ubudiyah, Tahsin Al-Qur'an, Tahfidz Al-Qur'an,
 * Unggul Office, Unggul Bahasa; baris.nama = label tampil, m.mapel = nama master).
 * Tidak ada kelompok IV dan tidak ada baris "Mulok***)".
 * III selalu ada ("-" bila rombel tanpa mapel unggulan).
 */
export function kelompokRaporSmp(semua: RaportMapel[]): KelompokRapor[] {
  if (!semua.length) return []
  const mapel = [...semua].sort((a, b) => rankMapel(a.mapel) - rankMapel(b.mapel))
  const kategori = (m: RaportMapel) => m.kategori === MULOK ? KEUNGGULAN : m.kategori
  const dasar = KATEGORI_PER_JENJANG.SMP.filter(k => k !== MULOK) as string[]
  const lain = [...new Set(mapel.map(kategori))].filter(k => !dasar.includes(k))
  let no = 0
  return [...dasar, ...lain]
    .map(k => ({ k, isi: mapel.filter(m => kategori(m) === k) }))
    .filter(g => g.isi.length || g.k === KEUNGGULAN)
    .map((g, i): KelompokRapor => ({
      judul: `${ROMAWI[i]}. ${g.k === KEUNGGULAN ? 'MUATAN UNGGULAN' : g.k.toUpperCase()}`,
      baris: g.isi.length
        ? g.isi.map(m => ({ no: String(++no), nama: g.k === KEUNGGULAN ? namaTampilUnggulanSmp(m.mapel) : m.mapel, m }))
        : [{ no: '', nama: '-', m: null }]
    }))
}
