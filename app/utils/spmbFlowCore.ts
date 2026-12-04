// Logika murni panel "Tes & Kelulusan" SPMB (tanpa Vue/Nuxt) supaya bisa dites
// dengan node dan dipakai server maupun komponen admin.
import { acakan, kocok, sidik } from './cbtAcak.ts'

export const BERKAS_WAJIB = [
  { kunci: 'kk', label: 'Kartu Keluarga' },
  { kunci: 'akta', label: 'Akta Kelahiran' },
  { kunci: 'ktp', label: 'KTP Orang Tua / Wali' },
  { kunci: 'ijazah', label: 'Ijazah / SKL' },
  { kunci: 'foto', label: 'Pas Foto' }
]

// 'ktp' dianggap ada bila salah satu KTP (umum/ayah/ibu/wali) sudah diunggah.
const KUNCI_KTP = ['ktp', 'ktp_ayah', 'ktp_ibu', 'ktp_wali']

const terisi = (v: unknown) => typeof v === 'string' && v.trim() !== ''

// Hanya mengembalikan label + ada/tidak; path file tidak ikut (aman untuk publik).
export function daftarBerkas(dokumen: Record<string, string> | null | undefined) {
  const d = dokumen || {}
  return BERKAS_WAJIB.map(b => ({
    kunci: b.kunci,
    label: b.label,
    ada: b.kunci === 'ktp' ? KUNCI_KTP.some(k => terisi(d[k])) : terisi(d[b.kunci])
  }))
}

export function jumlahBerkas(dokumen: Record<string, string> | null | undefined): number {
  return daftarBerkas(dokumen).filter(b => b.ada).length
}

// Skor tes minimal untuk dianggap lulus tes masuk; KKM gelombang yang lebih tinggi tetap dipakai.
export const MIN_SKOR_TES = 75
export const batasLulusTes = (kkm: number | null | undefined) => Math.max(MIN_SKOR_TES, Number(kkm) || 0)

export function sudahBayar(status: string): boolean {
  const s = String(status || '').trim().toLowerCase()
  return s === 'pembayaran terverifikasi' || s === 'diterima'
}

export const MIN_RATA_WAWANCARA = 60

export interface SkorWawancara { skor: number | null, skor_quran?: number | null, skor_siswa?: number | null }
/** Rata-rata tiga skor (baca Qur'an, wawancara siswa, wawancara orang tua); null bila ada yang kosong. */
export function rataWawancara(waw: SkorWawancara | null | undefined): number | null {
  if (!waw) return null
  const s = [waw.skor_quran, waw.skor_siswa, waw.skor]
  if (s.some(v => v === null || v === undefined)) return null
  return Math.round((s as number[]).reduce((a, b) => a + b, 0) / 3)
}

// Lulus bila skor tes >= KKM dan rata-rata tiga skor wawancara >= 60; otomatis ikut skor terbaru.
export function rekomendasiKelulusan(
  tes: { skor: number } | null | undefined,
  waw: SkorWawancara | null | undefined,
  kkm: number
): 'Lulus' | 'Tidak Lulus' | 'Belum Lengkap' {
  const rata = rataWawancara(waw)
  if (!tes || rata === null) return 'Belum Lengkap'
  return tes.skor >= kkm && rata >= MIN_RATA_WAWANCARA ? 'Lulus' : 'Tidak Lulus'
}

export function pilihCepat(
  semua: Array<{ id: string, sudahTes: boolean, pengingat: number, wawancaraSelesai: boolean, ditolak?: boolean }>,
  mode: 'semua' | 'kosong' | 'belumtes' | 'diingatkan' | 'belumwawancara'
): string[] {
  // Pendaftar yang ditolak tidak pernah ikut pilihan cepat (jangan sampai dikirimi WA massal).
  const baris = semua.filter(b => !b.ditolak)
  switch (mode) {
    case 'semua': return baris.map(b => b.id)
    case 'belumtes': return baris.filter(b => !b.sudahTes).map(b => b.id)
    case 'diingatkan': return baris.filter(b => !b.sudahTes && b.pengingat >= 1).map(b => b.id)
    case 'belumwawancara': return baris.filter(b => !b.wawancaraSelesai).map(b => b.id)
    default: return []
  }
}

// Label riwayat WA yang ditulis akses-ortu.post.ts ke wa_outbox.status.
export const LABEL_WA_AKSES = 'Akses Portal Orang Tua'

// Label riwayat WA yang ditulis wa-hasil.post.ts ke wa_outbox.status.
export function labelWaHasil(keputusan: string): string | null {
  return keputusan === 'Lulus' ? 'Hasil Tes — Lulus' : keputusan === 'Tidak Lulus' ? 'Hasil Tes — Tidak Lulus' : null
}

// "Sudah dikabari" = riwayat punya WA hasil yang cocok dengan keputusan SAAT INI
// (keputusan berubah Lulus -> Tidak Lulus berarti perlu kabar baru).
export function sudahDikabariHasil(keputusan: string, perJenis: Record<string, number> | null | undefined): boolean {
  const label = labelWaHasil(keputusan)
  return !!label && (perJenis?.[label] || 0) > 0
}

export function ringkasanAlur(
  baris: Array<{ berkas: number, sudahTes: boolean, wawancaraSelesai: boolean, keputusan: string, ditempatkan: boolean }>
) {
  return {
    total: baris.length,
    berkasLengkap: baris.filter(b => b.berkas >= BERKAS_WAJIB.length).length,
    sudahTes: baris.filter(b => b.sudahTes).length,
    sudahWawancara: baris.filter(b => b.wawancaraSelesai).length,
    lulus: baris.filter(b => b.keputusan === 'Lulus').length,
    belumDiputuskan: baris.filter(b => b.keputusan === 'Belum Diputuskan').length,
    ditempatkan: baris.filter(b => b.keputusan === 'Lulus' && b.ditempatkan).length
  }
}

// Nomor gelombang berikutnya (maks + 1). Server menerima 1–20; null bila sudah penuh.
export function nomorGelombangBaru(gelombang: Array<{ gelombang: number }>): number | null {
  const n = gelombang.reduce((m, g) => Math.max(m, g.gelombang), 0) + 1
  return n > 20 ? null : n
}

// Perkiraan lama antrean WA: jeda acak 15–30 detik, rata-rata 22,5 detik per pesan.
export function estimasiKirimWa(jumlah: number): string {
  if (jumlah <= 0) return ''
  const total = Math.round(jumlah * 22.5)
  if (total < 60) return `sekitar ${total} detik`
  const menit = Math.floor(total / 60)
  const detik = total % 60
  return `sekitar ${menit} menit${detik ? ` ${detik} detik` : ''}`
}

// Lengkapi isian form per pendaftar: hanya menambah id yang belum punya entri,
// entri yang sudah ada (mungkin sedang diketik) tidak disentuh. Objek yang sama
// dikembalikan bila tidak ada yang kurang.
export function isiYangKurang<T>(sekarang: Record<string, T>, ids: string[], buat: (id: string) => T): Record<string, T> {
  const kurang = ids.filter(id => !(id in sekarang))
  if (!kurang.length) return sekarang
  const hasil = { ...sekarang }
  for (const id of kurang) hasil[id] = buat(id)
  return hasil
}

const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

/** Jadwal tes untuk kartu: hari, tanggal, jam mulai & selesai dalam WIB (UTC+7, tanpa DST). Null bila belum diatur. */
export function jadwalKartu(tesAt: string | null | undefined, durasiMenit: number) {
  const mulai = tesAt ? new Date(tesAt) : null
  if (!mulai || Number.isNaN(mulai.getTime())) return null
  const wib = (d: Date) => new Date(d.getTime() + 7 * 3600_000)
  const jam = (d: Date) => `${String(wib(d).getUTCHours()).padStart(2, '0')}.${String(wib(d).getUTCMinutes()).padStart(2, '0')} WIB`
  const w = wib(mulai)
  return {
    hari: NAMA_HARI[w.getUTCDay()]!,
    tanggal: `${w.getUTCDate()} ${NAMA_BULAN[w.getUTCMonth()]} ${w.getUTCFullYear()}`,
    jam: jam(mulai),
    selesai: jam(new Date(mulai.getTime() + durasiMenit * 60_000)),
    durasi: durasiMenit
  }
}

/** Worker WA hanya mengirim 06.00–20.59 WIB; di luar itu antrean menunggu. */
export function dalamJamKirim(sekarang: Date = new Date()): boolean {
  const jam = new Date(sekarang.getTime() + 7 * 3600_000).getUTCHours()
  return jam >= 6 && jam < 21
}

/** Pesan toast setelah klik kirim: apa adanya soal yang masuk antrean, yang gagal, dan kapan dikirim. */
export function pesanAntrean(
  r: { diantrikan?: number, sudahAntre?: number, tanpaNomor?: number, gagal?: number },
  sekarang: Date = new Date()
): string {
  const masuk = r.diantrikan || 0
  const catatan = [
    r.tanpaNomor ? `${r.tanpaNomor} tanpa nomor WA valid` : '',
    r.gagal ? `${r.gagal} gagal dimasukkan, coba lagi` : '',
    r.sudahAntre ? `${r.sudahAntre} sudah ada di antrean` : ''
  ].filter(Boolean).join(', ')
  if (!masuk) return `Tidak ada pesan yang masuk antrean${catatan ? ` (${catatan})` : ''}.`
  const jadwal = dalamJamKirim(sekarang)
    ? 'Sistem mengirimnya otomatis satu per satu di latar belakang (jeda acak 15–30 detik), halaman ini boleh ditutup.'
    : 'Sekarang di luar jam kirim, pesan menunggu jam kirim 06.00–21.00 WIB lalu terkirim otomatis satu per satu.'
  return `${masuk} pesan masuk antrean. ${jadwal}${catatan ? ` Catatan: ${catatan}.` : ''}`
}

/* ---------- Bank Soal SPMB per mata pelajaran ---------- */
// Urutan section tes masuk. Soal lama tanpa mapel masuk section "Umum" di akhir.
export const SPMB_MAPEL = ['Matematika', 'Bahasa Indonesia', 'Bahasa Inggris', 'Tes Potensi Akademik (TPA)'] as const
export const MAPEL_UMUM = 'Umum'

/** Nama mapel baku dari teks bebas (impor Word); '' bila tidak dikenali. */
export function mapelSpmb(teks: unknown): string {
  const t = String(teks ?? '').trim().toLowerCase()
  if (!t) return ''
  if (t === 'tpa' || t.includes('potensi akademik')) return SPMB_MAPEL[3]
  return SPMB_MAPEL.find(m => m.toLowerCase() === t) || ''
}

/** Kelompokkan soal per mapel sesuai urutan SPMB_MAPEL (urutan soal dalam kelompok tetap). */
export function kelompokMapel<T extends { mapel?: string | null }>(soal: T[]): Array<[string, T[]]> {
  const urut = [...SPMB_MAPEL, MAPEL_UMUM] as string[]
  const peta = new Map<string, T[]>()
  for (const q of soal) {
    const m = urut.includes(q.mapel || '') ? q.mapel! : MAPEL_UMUM
    if (!peta.has(m)) peta.set(m, [])
    peta.get(m)!.push(q)
  }
  return urut.filter(m => peta.has(m)).map(m => [m, peta.get(m)!])
}

/**
 * Soal satu calon siswa: `n` soal dibagi rata ke tiap mapel (sisa ke mapel awal; mapel yang soalnya kurang
 * diberikan semua, kekurangannya diambil mapel lain). Acak: tiap mapel dikocok sekali per jenjang, lalu
 * pendaftar mengambil jendela bergeser `geser`, jadi himpunan soal antar calon siswa berbeda. Hasil urut per mapel.
 */
export function soalPerMapel<T extends { mapel?: string | null }>(bank: T[], n: number, acak: { benih: string, geser: number } | null): T[] {
  const grup = kelompokMapel(bank)
  const kuota = grup.map(() => 0)
  let sisa = Math.min(n, bank.length)
  while (sisa > 0) {
    for (let i = 0; i < grup.length && sisa > 0; i++) if (kuota[i]! < grup[i]![1].length) { kuota[i]!++; sisa-- }
  }
  return grup.flatMap(([m, soal], i) => {
    if (!acak) return soal.slice(0, kuota[i])
    const dasar = kocok(soal, acakan(sidik(`${acak.benih}|${m}`)))
    return Array.from({ length: kuota[i]! }, (_, j) => dasar[(acak.geser + j) % dasar.length]!)
  })
}
