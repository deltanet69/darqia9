// Aturan & data raport khusus SMP IT BCA (sumber: Raport SMP 9.2 ver. 21,5 & Format Nilai IPA ASTS).
// Hitungan umum (nilai Agenda, peringkat, ringkasan) ada di raportCore.ts.
import type { KelompokRapor, RaportMapel } from './raportCore.ts'
import { KATEGORI_PER_JENJANG } from './mapelKategori.ts'

const MULOK = 'Kelompok Muatan Lokal'
const KEUNGGULAN = 'Muatan Keunggulan'

// Struktur rapor SMP keputusan user 18 Des 2026 (menggantikan gabungan satu
// kelompok III format Excel di 82d889c/5fc3883): III dan IV adalah nilai yang
// BERBEDA dan dihitung masing-masing. Ujian Praktik SMP+SMK di akhir
// II Muatan Kewilayahan (baris 12 SMP), total rapor SMP 20 baris.
// III. MUATAN UNGGULAN = mapel beneran berkategori Muatan Keunggulan, nilai
// dari Agenda (manual Leger per buku bisa menimpa, seperti mapel lain).
// IV. KELOMPOK MUATAN LOKAL = nilai ujian lisan manual terpisah per siswa
// (raport_mulok, diisi di Leger); manual kosong ikut nilai Agenda subjek yang
// sama. Unggul Bahasa & Tahfidz Al-Qur'an satu subjek master dwi-kategori
// (Keunggulan + tambahan Mulok), tampil di kedua kelompok dengan nilai beda.
// Semua item sudah ada di master mapel sebagai 6 subjek unik; "Tahfidz" (III)
// dan "Tahsin Al-Qur'an" (IV) hanya label tampil, master tidak di-rename dan
// tidak dibuat subjek duplikat (Agenda tetap "Yanbu'a Tahsin Al-Qur'an").
// Subjek master pemegang slot Unggul Bahasa bernama "English Club"
// (Keunggulan + tambahan Mulok): nama itu hanya dikenali sebagai item IV
// Muatan Lokal "Unggul Bahasa" agar kolom leger + nilai raport_mulok-nya
// terintegrasi dengan baris IV rapor; kelompok III tidak diubah.
export const MAPEL_UNGGULAN_SMP = ['Unggul Bahasa', 'ICT', 'Tahfidz'] as const
export const MAPEL_MULOK_SMP = ['Ubudiyah', "Tahsin Al-Qur'an", "Tahfidz Al-Qur'an", 'Unggul Office', 'Unggul Bahasa'] as const
const KATA_KUNCI_UNGGULAN_SMP = ['unggul bahasa', 'ict', 'tahfidz']
const KATA_KUNCI_MULOK_SMP = ['ubudiyah', 'tahsin', 'tahfidz', 'unggul office', 'unggul bahasa']

const cocokKataKunci = (nama: string, kataKunci: string) =>
  kataKunci === 'ict' ? /\bict\b/i.test(nama) : nama.toLowerCase().includes(kataKunci)
const indeksItem = (nama: string, daftar: readonly string[]) =>
  daftar.findIndex(k => cocokKataKunci(nama, k))
// Indeks item IV dari nama master; "English Club" = Unggul Bahasa (IV saja).
const indeksMulok = (nama: string) => {
  const i = indeksItem(nama, KATA_KUNCI_MULOK_SMP)
  return i >= 0 ? i : /^english\s+club$/i.test(nama.trim()) ? MAPEL_MULOK_SMP.indexOf('Unggul Bahasa') : -1
}

/** Mapel III. Muatan Unggulan SMP (Unggul Bahasa/ICT/Tahfidz) dari nama master. */
export const adalahMapelUnggulanSmp = (nama: string) => indeksItem(nama, KATA_KUNCI_UNGGULAN_SMP) >= 0
/** Mapel IV. Kelompok Muatan Lokal SMP (ujian lisan) dari nama master. */
export const adalahMapelMulokSmp = (nama: string) => indeksMulok(nama) >= 0
/** Enam subjek khusus SMP (III+IV) yang buku Agenda-nya wajib dimuat walau tidak terjadwal. */
export const adalahMapelKhususSmp = (nama: string) => adalahMapelUnggulanSmp(nama) || adalahMapelMulokSmp(nama)

/** Nama tampil III dari nama master ("Tahfidz Al-Qur'an" -> "Tahfidz"); nama lain apa adanya. */
export const namaTampilUnggulanSmp = (nama: string): string => {
  const i = indeksItem(nama, KATA_KUNCI_UNGGULAN_SMP)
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
  m.kategori === KEUNGGULAN ? indeksItem(m.mapel, KATA_KUNCI_UNGGULAN_SMP) : -1
const itemMulok = (m: RaportMapel) =>
  m.kategori === MULOK || m.kategoriTambahan === MULOK ? indeksMulok(m.mapel) : -1

/**
 * Perluas daftar mapel satu siswa SMP menjadi baris rapor 1-19: subjek
 * dwi-kategori (Unggul Bahasa, Tahfidz Al-Qur'an) jadi dua baris terpisah,
 * III dari Agenda dan IV ujian lisan manual (nilaiMulok per nama item IV;
 * kosong = ikut nilai Agenda subjek yang sama, termasuk manual Leger buku).
 * Dipanggil susunRaport sesudah katrol + manual buku, jadi fallback IV adalah
 * nilai Agenda final yang sama dengan yang tampil di III. Pertemuan/hadir IV
 * dinolkan agar kehadiran KBM tidak menghitung buku yang sama dua kali;
 * tanda S/I/A tetap dari input kehadiran apa adanya.
 */
export function perluasMapelSmp(mapel: RaportMapel[], nilaiMulok: Map<string, number>): RaportMapel[] {
  const lain: RaportMapel[] = []
  const iii: RaportMapel[] = []
  const iv: RaportMapel[] = []
  for (const m of mapel) {
    const iU = itemUnggulan(m)
    const iM = itemMulok(m)
    // III hanya untuk mapel Muatan Unggulan yang terjadwal di rombel ini;
    // belum diinput admin ke jadwal = tidak tampil (dan tidak terhitung
    // jumlah/rata-rata). IV subjek dwi-kategori tetap tampil di bawah.
    if (iU >= 0 && m.unggulanTerjadwal !== false) iii.push({ ...m, kelompokSmp: 'unggulan' })
    if (iM >= 0) {
      const item = MAPEL_MULOK_SMP[iM]!
      const manualLisan = nilaiMulok.get(item)
      iv.push({
        ...m, kelompokSmp: 'mulok', mulokSmp: item,
        hadir: 0, pertemuan: 0,
        nilaiOtomatis: m.nilai,
        manualMulok: manualLisan !== undefined,
        manual: manualLisan !== undefined || !!m.manualBuku,
        nilai: manualLisan ?? m.nilai
      })
    }
    if (iU < 0 && iM < 0) {
      // Subjek Keunggulan/Mulok di luar daftar resmi tetap tampil di kelompoknya
      // (nilai Agenda), tidak dibuang diam-diam; Keunggulan tetap syarat terjadwal.
      if (m.kategori === KEUNGGULAN && m.unggulanTerjadwal !== false) iii.push({ ...m, kelompokSmp: 'unggulan' })
      else if (m.kategori === MULOK || m.kategoriTambahan === MULOK) iv.push({ ...m, kelompokSmp: 'mulok', hadir: 0, pertemuan: 0 })
      else lain.push(m)
    }
  }
  const urutItem = (indeks: (nama: string) => number, jumlah: number) => (a: RaportMapel, b: RaportMapel) =>
    (indeks(a.mapel) < 0 ? jumlah : indeks(a.mapel))
    - (indeks(b.mapel) < 0 ? jumlah : indeks(b.mapel))
    || a.mapel.localeCompare(b.mapel)
  iii.sort(urutItem(nama => indeksItem(nama, KATA_KUNCI_UNGGULAN_SMP), KATA_KUNCI_UNGGULAN_SMP.length))
  iv.sort(urutItem(indeksMulok, MAPEL_MULOK_SMP.length))
  return [...lain, ...iii, ...iv]
}

/**
 * Susunan raport SMP: I Muatan Nasional, II Muatan Kewilayahan,
 * III. MUATAN UNGGULAN (Unggul Bahasa, ICT, Tahfidz) hanya tampil untuk
 * mapel yang terjadwal di rombel itu (unggulanTerjadwal; belum diinput
 * admin ke jadwal = kelompok/itemnya tidak muncul sama sekali).
 * IV. KELOMPOK MUATAN LOKAL selalu tampil lengkap; item tanpa subjek/buku
 * jadi baris nama dengan nilai kosong. Nomor romawi mengikuti kelompok
 * yang tampil. Baris dari perluasMapelSmp dibedakan kelompokSmp; daftar
 * belum diperluas (fixture) diklasifikasikan dari kategori + nama.
 */
export function kelompokRaporSmp(semua: RaportMapel[]): KelompokRapor[] {
  if (!semua.length) return []
  const dasar = (KATEGORI_PER_JENJANG.SMP as readonly string[]).filter(k => k !== KEUNGGULAN && k !== MULOK)
  const lainKategori = [...new Set(semua.map(m => m.kategori))]
    .filter(k => k && !dasar.includes(k) && k !== KEUNGGULAN && k !== MULOK)
  const diKelompok = (m: RaportMapel, kelompok: 'unggulan' | 'mulok') =>
    m.kelompokSmp ? m.kelompokSmp === kelompok
      : kelompok === 'unggulan' ? m.kategori === KEUNGGULAN : m.kategori === MULOK || m.kategoriTambahan === MULOK
  const barisKhusus = (kelompok: 'unggulan' | 'mulok', daftar: readonly string[], kataKunci: readonly string[], label: (n: string) => string) => {
    const isi = semua.filter(m => diKelompok(m, kelompok))
    const terpakai = new Set<RaportMapel>()
    const baris = daftar.map((item, i) => {
      // Baris IV dicocokkan dari nama item ujian lisannya (mulokSmp) dulu:
      // subjek master "English Club" adalah item IV "Unggul Bahasa".
      const m = isi.find(x => !terpakai.has(x) && (kelompok === 'mulok'
        ? x.mulokSmp === item || indeksMulok(x.mapel) === i
        : indeksItem(x.mapel, kataKunci) === i)) ?? null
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
  const sisa = semua.filter(m => !m.kelompokSmp && ![...dasar, ...lainKategori, KEUNGGULAN, MULOK].includes(m.kategori) && m.kategoriTambahan !== MULOK)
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
