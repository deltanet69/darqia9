// Aturan & data raport khusus SMP IT BCA (sumber: Raport SMP 9.2 ver. 21,5 & Format Nilai IPA ASTS).
// Hitungan umum (nilai Agenda, peringkat, ringkasan) ada di raportCore.ts.
import type { KelompokRapor, RaportMapel } from './raportCore.ts'
import { KATEGORI_PER_JENJANG } from './mapelKategori.ts'

const MULOK = 'Kelompok Muatan Lokal'
const KEUNGGULAN = 'Muatan Keunggulan'

// Struktur rapor SMP keputusan user 26 Des 2026 (menggantikan model
// dwi-kategori 18 Des): III dan IV adalah MASTER MAPEL YANG BERBEDA, input
// nilai masing-masing terpisah, tidak ada subjek berkategori ganda
// (Muatan Keunggulan + Kelompok Muatan Lokal).
// III. MUATAN UNGGULAN = mapel aktif berkategori Muatan Keunggulan
// (Unggul Bahasa, ICT, Unggul Tahfidz), nilai dari Agenda Mengajar, dan
// hanya tampil di rapor/leger rombel yang mapelnya terjadwal aktif.
// IV. KELOMPOK MUATAN LOKAL = bukan mapel aktif (Ubudiyah, Tahsin
// Al-Qur'an, Unggul Tahfidz Qur'an, Unggul Office, Unggul Bahasa), master
// sendiri-sendiri, nilai HANYA isian manual di Leger (raport_mulok),
// tanpa fallback nilai Agenda. Baris IV selalu 5 di semua rombel,
// disintetiskan di perluasMapelSmp tanpa bergantung buku/subjek Agenda.
// Nama master lama "English Club" dan "Tahfidzul Qur'an" (sebelum SQL
// rename 0189 jalan) tetap dikenali sebagai Unggul Bahasa / Unggul
// Tahfidz III agar kode aman sebelum SQL dijalankan. Kunci lama
// raport_mulok "Tahfidz Al-Qur'an" dibaca sebagai item IV "Unggul Tahfidz
// Qur'an" (useRaportSiswa) dan di-rename SQL 0189. Master Tahsin bernama
// "Yanbu'a Tahsin Al-Qur'an", label rapor/leger "Tahsin Al-Qur'an" adalah
// kunci raport_mulok (0177) dan tidak boleh diganti sembarangan.
export const MAPEL_UNGGULAN_SMP = ['Unggul Bahasa', 'ICT', 'Unggul Tahfidz'] as const
export const MAPEL_MULOK_SMP = ['Ubudiyah', "Tahsin Al-Qur'an", "Unggul Tahfidz Qur'an", 'Unggul Office', 'Unggul Bahasa'] as const
const KATA_KUNCI_UNGGULAN_SMP = ['unggul bahasa', 'ict', 'unggul tahfidz']
const KATA_KUNCI_MULOK_SMP = ['ubudiyah', 'tahsin', 'tahfidz', 'unggul office', 'unggul bahasa']

const cocokKataKunci = (nama: string, kataKunci: string) =>
  kataKunci === 'ict' ? /\bict\b/i.test(nama) : nama.toLowerCase().includes(kataKunci)
const indeksItem = (nama: string, daftar: readonly string[]) =>
  daftar.findIndex(k => cocokKataKunci(nama, k))
// Indeks item III dari nama master; nama lama sebelum rename SQL 0189
// tetap dikenali: "English Club" = Unggul Bahasa, "Tahfidzul Qur'an" =
// Unggul Tahfidz. Kategori tetap harus Keunggulan (dijaga pemanggil),
// jadi item IV berkategori Mulok tidak pernah masuk III.
const indeksUnggulan = (nama: string) => {
  const i = indeksItem(nama, KATA_KUNCI_UNGGULAN_SMP)
  if (i >= 0) return i
  if (/^english\s+club$/i.test(nama.trim())) return 0
  if (/tahfidz/i.test(nama)) return 2
  return -1
}
const indeksMulok = (nama: string) => indeksItem(nama, KATA_KUNCI_MULOK_SMP)

/** Mapel III. Muatan Unggulan SMP: kategori Keunggulan + nama item resmi. */
export const adalahMapelUnggulanSmp = (nama: string, kategori?: string) =>
  kategori === KEUNGGULAN && indeksUnggulan(nama) >= 0
/** Mapel IV. Kelompok Muatan Lokal SMP: kategori Mulok + nama item resmi. */
export const adalahMapelMulokSmp = (nama: string, kategori?: string) =>
  kategori === MULOK && indeksMulok(nama) >= 0
/** Subjek khusus SMP III/IV (sadar kategori; nama sama beda kategori = subjek beda). */
export const adalahMapelKhususSmp = (nama: string, kategori?: string) =>
  adalahMapelUnggulanSmp(nama, kategori) || adalahMapelMulokSmp(nama, kategori)

/** Nama tampil III dari nama master ("English Club" -> "Unggul Bahasa"). */
export const namaTampilUnggulanSmp = (nama: string): string => {
  const i = indeksUnggulan(nama)
  return i >= 0 ? MAPEL_UNGGULAN_SMP[i]! : nama
}
/** Nama tampil IV dari nama master ("Yanbu'a Tahsin Al-Qur'an" -> "Tahsin Al-Qur'an"). */
export const namaTampilMulokSmp = (nama: string): string => {
  const i = indeksMulok(nama)
  return i >= 0 ? MAPEL_MULOK_SMP[i]! : nama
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

/** "Seni dan Prakarya" jadi dua baris Seni Budaya & Prakarya bernilai sama, ikut dijumlah dua kali (Leger Excel kolom K & L). */
export const pecahMapelSmp = (m: RaportMapel): RaportMapel[] =>
  /^seni dan prakarya$/i.test(m.mapel.trim()) ? [{ ...m, mapel: 'Seni Budaya' }, { ...m, mapel: 'Prakarya' }] : [m]

// Urutan mapel I-II sesuai tab Data Guru / Leger raport SMP.
const URUTAN_MAPEL_SMP = [
  'Pendidikan Agama Islam', 'Pendidikan Pancasila', 'Bahasa Indonesia', 'Bahasa Inggris', 'Matematika',
  'Seni Budaya', 'Prakarya', 'Ilmu Pengetahuan Alam', 'Ilmu Pengetahuan Sosial', 'Pendidikan Jasmani',
  'Teknologi Informasi dan Komunikasi', 'Ujian Praktik'
].map(n => n.toLowerCase().replace(/[^a-z0-9]/g, ''))

const rankMapel = (nama: string) => {
  // Ujian Praktik SMP di akhir II Muatan Kewilayahan (sesudah TIK); label
  // terpilih "Ujian Praktik (Bahasa Indonesia)" tidak ikut nama dalam kurung.
  if (/^ujian praktik\b/i.test(nama.trim())) return URUTAN_MAPEL_SMP.indexOf('ujianpraktik')
  const k = nama.toLowerCase().replace(/[^a-z0-9]/g, '')
  const i = URUTAN_MAPEL_SMP.indexOf(k)
  const j = i >= 0 ? i : URUTAN_MAPEL_SMP.findIndex(u => k.includes(u))
  return j >= 0 ? j : URUTAN_MAPEL_SMP.length
}

const itemUnggulan = (m: RaportMapel) =>
  m.kategori === KEUNGGULAN ? indeksUnggulan(m.mapel) : -1
const itemMulok = (m: RaportMapel) =>
  m.kategori === MULOK ? indeksMulok(m.mapel) : -1

/**
 * Susun baris rapor satu siswa SMP: mapel aktif I/II apa adanya, III Muatan
 * Unggulan dari Agenda hanya bila terjadwal di rombel ini, dan IV Kelompok
 * Muatan Lokal tepat 5 baris sintetis manual-only (nilai raport_mulok per
 * nama item; kosong = kosong, TANPA fallback nilai Agenda). Baris subjek
 * berkategori Mulok dari Agenda (buku lama Ubudiyah/Yanbu'a/dll) dibuang:
 * IV bukan mapel aktif dan tidak punya buku Agenda. KKM baris IV = KKM
 * efektif rombel (diteruskan susunRaport), sama dengan kolom lain.
 * Dipanggil sebelum ringkasan agar semua baris terhitung masing-masing di
 * jumlah/rata-rata/ranking/remedial/status.
 */
export function perluasMapelSmp(mapel: RaportMapel[], nilaiMulok: Map<string, number>, kkm = 75): RaportMapel[] {
  const lain: RaportMapel[] = []
  const iii: RaportMapel[] = []
  for (const m of mapel) {
    if (m.kategori === MULOK) continue // IV bukan mapel aktif: bukan dari Agenda
    const iU = itemUnggulan(m)
    if (iU >= 0) {
      // III hanya untuk mapel Muatan Unggulan yang terjadwal di rombel ini;
      // tidak terjadwal = baris hilang total, tidak terhitung apa pun.
      if (m.unggulanTerjadwal !== false) iii.push({ ...m, kelompokSmp: 'unggulan' })
    } else if (m.kategori === KEUNGGULAN) {
      // Subjek Keunggulan di luar daftar resmi yang terjadwal tetap tampil
      // menyusul (mapel aktif sungguhan), tidak dibuang diam-diam.
      if (m.unggulanTerjadwal !== false) iii.push({ ...m, kelompokSmp: 'unggulan' })
    } else lain.push(m)
  }
  iii.sort((a, b) =>
    (indeksUnggulan(a.mapel) < 0 ? MAPEL_UNGGULAN_SMP.length : indeksUnggulan(a.mapel))
    - (indeksUnggulan(b.mapel) < 0 ? MAPEL_UNGGULAN_SMP.length : indeksUnggulan(b.mapel))
    || a.mapel.localeCompare(b.mapel))
  const iv: RaportMapel[] = MAPEL_MULOK_SMP.map(item => {
    const manual = nilaiMulok.get(item)
    return {
      bukuId: `mulok-smp:${item}`, mapel: item, kategori: MULOK, guru: '', kkm,
      mode: 'akhir' as const, hadir: 0, pertemuan: 0, kehadiran: 0,
      tugas: null, jumlahTugas: 0, pts: null, pas: null,
      nilaiAsli: null, nilaiOtomatis: null,
      manual: manual !== undefined, manualMulok: manual !== undefined,
      kelompokSmp: 'mulok' as const, mulokSmp: item,
      nilai: manual ?? null, kurang: '', predikat: ''
    }
  })
  return [...lain, ...iii, ...iv]
}

/**
 * Susunan raport SMP: I Muatan Nasional, II Muatan Kewilayahan,
 * III. MUATAN UNGGULAN (Unggul Bahasa, ICT, Unggul Tahfidz) hanya tampil
 * untuk mapel yang terjadwal aktif di rombel itu; tidak terjadwal =
 * item/kelompoknya tidak muncul sama sekali. IV. KELOMPOK MUATAN LOKAL
 * selalu tampil lengkap 5 baris (isian manual Leger). Nomor romawi
 * mengikuti kelompok yang tampil. Baris dari perluasMapelSmp dibedakan
 * kelompokSmp; daftar belum diperluas (fixture) diklasifikasikan dari
 * kategori persis + nama item resmi.
 */
export function kelompokRaporSmp(semua: RaportMapel[]): KelompokRapor[] {
  if (!semua.length) return []
  const dasar = (KATEGORI_PER_JENJANG.SMP as readonly string[]).filter(k => k !== KEUNGGULAN && k !== MULOK)
  const lainKategori = [...new Set(semua.map(m => m.kategori))]
    .filter(k => k && !dasar.includes(k) && k !== KEUNGGULAN && k !== MULOK)
  const diKelompok = (m: RaportMapel, kelompok: 'unggulan' | 'mulok') =>
    m.kelompokSmp ? m.kelompokSmp === kelompok
      : kelompok === 'unggulan' ? m.kategori === KEUNGGULAN : m.kategori === MULOK
  const barisKhusus = (kelompok: 'unggulan' | 'mulok', daftar: readonly string[], kataKunci: readonly string[], label: (n: string) => string) => {
    const isi = semua.filter(m => diKelompok(m, kelompok))
    const terpakai = new Set<RaportMapel>()
    const baris = daftar.map((item, i) => {
      // Baris IV dicocokkan dari nama item manualnya (mulokSmp) dulu;
      // nama sama III/IV dibedakan kelompoknya, bukan namanya.
      const m = isi.find(x => !terpakai.has(x) && (kelompok === 'mulok'
        ? x.mulokSmp === item || indeksMulok(x.mapel) === i
        : indeksUnggulan(x.mapel) === i)) ?? null
      if (m) terpakai.add(m)
      return { nama: item, m }
    })
    // Subjek kelompok ini di luar daftar resmi menyusul sesudah item resmi.
    for (const m of isi.filter(x => !terpakai.has(x))) baris.push({ nama: label(m.mapel), m })
    return baris
  }
  const grup: { judul: string; baris: { nama: string; m: RaportMapel | null }[] }[] = []
  for (const k of [...dasar, ...lainKategori]) {
    const isi = semua
      .filter(m => !m.kelompokSmp && m.kategori === k)
      .sort((a, b) => rankMapel(a.mapel) - rankMapel(b.mapel) || a.mapel.localeCompare(b.mapel))
    if (isi.length) grup.push({ judul: k.toUpperCase(), baris: isi.map(m => ({ nama: m.mapel, m })) })
  }
  // Mapel berkategori kosong/asing tidak boleh hilang diam-diam dari rapor.
  const sisa = semua.filter(m => !m.kelompokSmp && ![...dasar, ...lainKategori, KEUNGGULAN, MULOK].includes(m.kategori))
  if (sisa.length) grup.push({ judul: 'MATA PELAJARAN LAIN', baris: sisa.map(m => ({ nama: m.mapel, m })) })
  // III hanya item yang ada (terjadwal); tidak ada yang terjadwal = kelompok
  // tidak tampil dan IV naik nomor romawinya.
  const barisUnggulan = barisKhusus('unggulan', MAPEL_UNGGULAN_SMP, KATA_KUNCI_UNGGULAN_SMP, namaTampilUnggulanSmp)
    .filter(b => b.m && b.m.unggulanTerjadwal !== false)
  if (barisUnggulan.length) grup.push({ judul: 'MUATAN UNGGULAN', baris: barisUnggulan })
  grup.push({ judul: 'KELOMPOK MUATAN LOKAL', baris: barisKhusus('mulok', MAPEL_MULOK_SMP, KATA_KUNCI_MULOK_SMP, namaTampilMulokSmp) })
  let no = 0
  return grup.map((g, i): KelompokRapor => ({
    judul: `${ROMAWI[i]}. ${g.judul}`,
    baris: g.baris.map(b => ({ no: String(++no), nama: b.nama, m: b.m }))
  }))
}
