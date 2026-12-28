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

// Batas lulus tes = KKM gelombang apa adanya (KKM 50 berarti skor 50 lulus).
// Angka bawaan hanya dipakai bila gelombang belum punya KKM (data belum lengkap),
// supaya batasnya tidak jatuh ke 0 dan semua anak dianggap lulus.
export const KKM_BAWAAN_TES = 75
export const batasLulusTes = (kkm: number | null | undefined) => {
  const n = kkm === null || kkm === undefined ? NaN : Number(kkm)
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : KKM_BAWAAN_TES
}

// Pencarian daftar SPMB: semua kata kunci harus cocok di salah satu field
// (nama anak/wali, NISN, no. pendaftaran, HP, jurusan, NIS). Tanda hubung dan
// spasi diabaikan supaya "SPMB27 SMP C7B4" dan "0812-3456" tetap ketemu.
export function cocokPencarianSpmb(kata: string, field: Array<string | null | undefined>): boolean {
  const kunci = String(kata || '').toLowerCase().split(/\s+/).map(s => s.replace(/[^a-z0-9]/g, '')).filter(Boolean)
  if (!kunci.length) return true
  const jerami = field.map(f => String(f || '').toLowerCase().replace(/[^a-z0-9]/g, ''))
  return kunci.every(k => jerami.some(j => j.includes(k)))
}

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

/* ---------- Log & antrean WA terstruktur (migrasi 0165) ---------- */
// Fungsi notifikasi WA SPMB: pengelompokan log per fungsi -> template.
// Urutan + warna sama dengan preview yang disetujui owner.
export const FUNGSI_WA = [
  { id: 'pendaftaran', nama: 'Pendaftaran', warna: '#2563eb' },
  { id: 'status', nama: 'Status Pendaftaran', warna: '#7c3aed' },
  { id: 'tes', nama: 'Tes & Wawancara', warna: '#d97706' },
  { id: 'hasil', nama: 'Hasil / Keputusan', warna: '#128c4b' },
  { id: 'akses', nama: 'Akses Portal Orang Tua', warna: '#0891b2' },
  { id: 'pembayaran', nama: 'Pembayaran Tahap Awal', warna: '#b45309' },
  { id: 'pengumuman', nama: 'Pengumuman', warna: '#64748b' }
] as const
export type FungsiWa = (typeof FUNGSI_WA)[number]['id']

export const slugWa = (label: string): string =>
  String(label || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

// Kunci template sistem -> fungsi. Template manual (kunci kosong/id template)
// masuk Pengumuman; label status pendaftaran masuk Status Pendaftaran.
const FUNGSI_DARI_KUNCI: Record<string, FungsiWa> = {
  bukti_pendaftaran: 'pendaftaran',
  linktes: 'tes',
  pengingat: 'tes',
  hasil_lulus: 'hasil',
  hasil_tidak: 'hasil',
  akses_portal: 'akses',
  tahap_awal_tagihan: 'pembayaran',
  tahap_awal_pengingat: 'pembayaran',
  tahap_awal_lunas: 'pembayaran',
  info: 'pengumuman',
  alert: 'pengumuman'
}
const STATUS_PENDAFTARAN = ['menunggu verifikasi', 'pembayaran terverifikasi', 'diterima', 'ditolak']

/**
 * Petakan satu baris log WA (label di wa_outbox.status + kunci template bila
 * ada) ke fungsi + template_kunci. Dipakai server saat mengantrekan/membaca
 * log lama dan client saat mengelompokkan, supaya mapping-nya satu sumber.
 */
export function fungsiWaDariLabel(label: string, kunci?: string | null): { fungsi: FungsiWa, templateKunci: string } {
  const k = String(kunci || '').trim()
  if (k && FUNGSI_DARI_KUNCI[k]) return { fungsi: FUNGSI_DARI_KUNCI[k], templateKunci: k }
  if (k.startsWith('status:')) return { fungsi: 'status', templateKunci: k }
  if (k) return { fungsi: 'pengumuman', templateKunci: k } // template manual: kunci = id template
  const l = String(label || '').trim().toLowerCase()
  if (l.startsWith('bukti pendaftaran')) return { fungsi: 'pendaftaran', templateKunci: 'bukti_pendaftaran' }
  if (l.startsWith('pembayaran tahap awal lunas')) return { fungsi: 'pembayaran', templateKunci: 'tahap_awal_lunas' }
  if (l.startsWith('tagihan pembayaran tahap awal')) return { fungsi: 'pembayaran', templateKunci: 'tahap_awal_tagihan' }
  if (l.startsWith('pengingat pembayaran tahap awal')) return { fungsi: 'pembayaran', templateKunci: 'tahap_awal_pengingat' }
  if (l.startsWith('akses portal')) return { fungsi: 'akses', templateKunci: 'akses_portal' }
  if (l.startsWith('hasil') && l.includes('tidak')) return { fungsi: 'hasil', templateKunci: 'hasil_tidak' }
  if (l.startsWith('hasil')) return { fungsi: 'hasil', templateKunci: 'hasil_lulus' }
  if (l.includes('link tes')) return { fungsi: 'tes', templateKunci: 'linktes' }
  if (l.startsWith('pengingat')) return { fungsi: 'tes', templateKunci: 'pengingat' }
  if (l === 'pengumuman umum') return { fungsi: 'pengumuman', templateKunci: 'info' }
  if (l === 'pemberitahuan penting') return { fungsi: 'pengumuman', templateKunci: 'alert' }
  if (STATUS_PENDAFTARAN.includes(l)) return { fungsi: 'status', templateKunci: `status:${slugWa(l)}` }
  return { fungsi: 'pengumuman', templateKunci: `manual:${slugWa(l) || 'tanpa-label'}` }
}

// Label sumber pemicu untuk ditampilkan di log; '' bila baris lama belum punya sumber.
export function labelSumberWa(sumber: string | null | undefined): string {
  switch (String(sumber || '').trim()) {
    case 'otomatis': return 'Otomatis'
    case 'admin': return 'Admin'
    case 'manual': return 'Manual (admin)'
    case 'kirim-ulang': return 'Kirim ulang'
    default: return ''
  }
}

/** Penjelasan kegagalan WA dalam bahasa awam; detail teknis tetap ditampilkan terpisah di UI. */
export function penjelasanGalatWa(galat: string | null | undefined): string {
  const g = String(galat || '')
  if (!g) return 'Pengiriman gagal tanpa keterangan dari gateway WhatsApp.'
  if (/not registered/i.test(g)) return 'Nomor ini tidak terdaftar di WhatsApp. Perbaiki nomor WA wali di data pendaftar, lalu kirim ulang.'
  if (/idempotency/i.test(g)) return 'Kemungkinan pesan sebenarnya sudah terkirim (kunci anti-dobel menolak kiriman kedua). Cek chat wali dulu sebelum kirim ulang.'
  if (/nomor.*tidak valid|tanpa nomor/i.test(g)) return 'Nomor WA wali tidak valid. Perbaiki nomor di data pendaftar, lalu kirim ulang dari tombol asalnya.'
  if (/session|disconnected|not connected|qr/i.test(g)) return 'Sesi WhatsApp sekolah sedang terputus. Hubungkan ulang sesi OpenWA, lalu kirim ulang.'
  return 'Pengiriman gagal. Lihat detail teknis di bawah; bila berulang, periksa sesi WhatsApp sekolah.'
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

/* ---------- Lanjutan internal antar jenjang (SMP -> SMK) ---------- */
// Satu orang, dua enrollment: record jenjang asal utuh, jenjang tujuan dibuatkan
// record Calon Siswa baru yang tertaut (students.siswa_asal_id, migrasi 0193).
// NIS/NISN unik PER JENJANG, jadi anak lanjutan tidak nabrak master siswa
// maupun kode keuangan jenjang asal.

export type KeadaanLanjutan = 'menunggu_konfirmasi' | 'tertaut' | 'bukan' | 'perlu_perbaikan'

export interface InfoLanjutan {
  keadaan: KeadaanLanjutan
  asalId: string
  asalNama: string
  asalGrade: string
  asalNis: string
  asalStatus: string
  lewat: 'NISN' | 'NIK'
  // Sisa tagihan di jenjang asal (peringatan saja, tidak digabung ke tujuan).
  tunggakanAsal?: number
}

export const labelLanjutan = (asalGrade: string): string =>
  asalGrade === 'SMP' ? 'Lanjutan SMP BCA' : asalGrade === 'SMK' ? 'Lanjutan SMK Attaqwa 9' : `Lanjutan ${asalGrade}`

export type AksiPenempatanLanjutan =
  | 'taut_sejenjang' // sudah ada siswa di jenjang tujuan: tautkan, jangan buat ganda
  | 'buat_baru' // pendaftar luar / bukan orang yang sama: record baru tanpa tautan asal
  | 'buat_baru_tertaut' // lanjutan terkonfirmasi: record baru + siswa_asal_id
  | 'menunggu_konfirmasi' // kandidat beda jenjang belum dikonfirmasi admin: jangan menaut diam-diam
  | 'perbaiki_tertaut_salah' // pendaftaran terlanjur tertaut ke record jenjang asal: buat record tujuan, pindah tautan

/**
 * Keputusan penempatan satu pendaftar terkait lanjutan internal.
 * `gradeTertaut`: grade record yang sekarang ditunjuk student_id pendaftaran
 * (null bila belum ditempatkan). Kandidat = siswa aktif jenjang lain yang
 * NISN-nya (atau NIK+tanggal lahirnya) sama.
 */
export function aksiPenempatanLanjutan(o: {
  jenjangTujuan: string
  gradeTertaut: string | null
  adaSejenjang: boolean
  adaKandidatBedaJenjang: boolean
  konfirmasi: 'tertaut' | 'bukan' | null
}): AksiPenempatanLanjutan {
  if (o.gradeTertaut && o.gradeTertaut !== o.jenjangTujuan) return 'perbaiki_tertaut_salah'
  if (o.adaSejenjang) return 'taut_sejenjang'
  if (!o.adaKandidatBedaJenjang) return 'buat_baru'
  if (o.konfirmasi === 'tertaut') return 'buat_baru_tertaut'
  if (o.konfirmasi === 'bukan') return 'buat_baru'
  return 'menunggu_konfirmasi'
}

/**
 * Catatan jujur hasil penempatan (endpoint penempatan) untuk toast admin:
 * setiap keadaan yang tidak berhasil disebut apa adanya, bukan disapu jadi
 * "periksa NISN/keputusan". Keadaan berhasil (ditempatkan, tertaut, dsb.)
 * dihitung pemanggil; di sini hanya catatan tambahannya.
 */
export function catatanKeadaanPenempatan(hasil: Array<{ keadaan: string }>): string {
  const n = (k: string) => hasil.filter(h => h.keadaan === k).length
  return [
    n('ditempatkan_lanjutan') ? `${n('ditempatkan_lanjutan')} anak lanjutan tercatat dengan record jenjang tujuan terpisah.` : '',
    n('diperbaiki_lanjutan') ? `${n('diperbaiki_lanjutan')} tautan lama diperbaiki jadi record jenjang tujuan terpisah.` : '',
    n('menunggu_konfirmasi_lanjutan') ? `${n('menunggu_konfirmasi_lanjutan')} menunggu konfirmasi lanjutan internal dulu (tombol Tautkan / Bukan Orang yang Sama).` : '',
    n('perlu_perbaikan_manual') ? `${n('perlu_perbaikan_manual')} perlu perbaikan manual (sudah ada kode/pembayaran jenjang tujuan).` : '',
    n('gagal_buat_siswa') ? `${n('gagal_buat_siswa')} gagal dibuatkan data Siswa SPMB — database menolak record baru (kemungkinan data bentrok dengan record lain). Coba lagi; bila tetap gagal, catat nama anaknya untuk dicek.` : '',
    n('gagal_sinkron_pendaftaran') ? `${n('gagal_sinkron_pendaftaran')} data siswanya terbentuk tapi pendaftaran gagal disinkronkan — cek dulu daftarnya sebelum mencatat ulang.` : '',
    n('belum_lulus') ? `${n('belum_lulus')} belum berkeputusan Lulus.` : '',
    n('tidak_ditemukan') ? `${n('tidak_ditemukan')} pendaftaran tidak ditemukan (mungkin sudah dihapus).` : '',
    n('sudah_ditempatkan') ? `${n('sudah_ditempatkan')} sudah tercatat sebelumnya.` : ''
  ].filter(Boolean).join(' ')
}
