// Logika murni Pembayaran Tahap Awal SPMB (tanpa Vue/Nuxt) supaya bisa dites
// dengan node dan dipakai server maupun panel setingan admin.
//
// Aturan alur (owner, 23 Des 2026): calon siswa yang sudah melunasi pembayaran
// tahap awal, orang tuanya baru mendapat akses Parent Portal. Pembayaran tahap
// awal = tanda keseriusan masuk SMP/SMK Darqia; info tagihan dikirim lewat WA
// karena portal belum aktif sebelum lunas.
//
// Setingan disimpan sebagai satu baris JSON di spmb_settings
// (key 'pembayaran_tahap_awal'), pola yang sama dengan kuota/rombel.

export const KUNCI_SETINGAN_TAHAP_AWAL = 'pembayaran_tahap_awal'

export const KUNCI_TPL_TAGIHAN = 'tahap_awal_tagihan'
export const KUNCI_TPL_PENGINGAT = 'tahap_awal_pengingat'
export const KUNCI_TPL_LUNAS = 'tahap_awal_lunas'

export const KODE_PAKET_TAHAP_AWAL = 'spmb1'
export const NOMINAL_TAHAP_AWAL_SPMB1 = 2287000

export const LABEL_WA_TAGIHAN = 'Tagihan Pembayaran Tahap Awal'
export const LABEL_WA_PENGINGAT_TAHAP_AWAL = 'Pengingat Pembayaran Tahap Awal'
export const LABEL_WA_LUNAS = 'Pembayaran Tahap Awal Lunas — Akses Portal Orang Tua'

export type BatasMode = 'hari' | 'tanggal'
export type BuktiMode = 'wa' | 'upload'
export type LewatBatasMode = 'tunggu' | 'tandai'

export interface SetinganTahapAwal {
  // Nominal tahap awal per jenjang (rupiah). Calon yang terpasang paket
  // spmb1 mengikuti nominal_1 paket itu; selain itu nominal setingan ini.
  nominalSmp: number
  nominalSmk: number
  // true = nominal SMP masih sementara (belum ditetapkan sekolah).
  nominalSmpSementara: boolean
  // Nominal khusus per jurusan SMK; 0 = ikut nominal SMK umum.
  nominalJurusanSmk: { AKL: number, TBSM: number, TKJ: number }
  batasMode: BatasMode
  batasHari: number // hari setelah dinyatakan diterima (mode 'hari')
  batasTanggal: string // 'YYYY-MM-DD' (mode 'tanggal')
  caraBayar: string
  bukti: BuktiMode
  lewatBatas: LewatBatasMode
  kirimTagihanOtomatis: boolean
  kirimLunasOtomatis: boolean
}

// Nominal tahap awal BUKAN Tingkat 1 penuh. Koreksi owner 23 Des 2026:
// tahap awal = paket Kode Keuangan `spmb1` "SPMB Gelombang 1 | 70%" di
// database produksi: grade SMK, nominal_1 Rp2.287.000 (potongan 70% dari
// Tingkat 1 reguler Rp7.625.000), nominal_2/3 tetap Rp5.300.000.
// Paket spmb1 hanya ada untuk SMK; nominal SMP belum ditetapkan sekolah:
// sementara disamakan Rp2.287.000 dan ditandai jelas di panel setingan.
// Cara bayar bawaan memakai rekening resmi SPMB yang sudah tampil di formulir
// publik (SPMB_REKENING di app/composables/useSpmbForm.ts) + bayar di TU.
export const SETINGAN_TAHAP_AWAL_BAWAAN: SetinganTahapAwal = {
  nominalSmp: 2287000,
  nominalSmk: 2287000,
  nominalSmpSementara: true,
  nominalJurusanSmk: { AKL: 0, TBSM: 0, TKJ: 0 },
  batasMode: 'hari',
  batasHari: 7,
  batasTanggal: '',
  caraBayar: 'Transfer Bank BRI 479401018388534 a.n. Dian Hardianti, atau bayar langsung ke Staf TU sekolah pada jam kerja.',
  bukti: 'wa',
  lewatBatas: 'tunggu',
  // WA tidak boleh langsung terkirim begitu tombol Terima diklik (aturan owner
  // 27 Dec 2026); tagihan dikirim manual sesudah keputusan final.
  kirimTagihanOtomatis: false,
  kirimLunasOtomatis: true
}

const angkaAman = (v: unknown, bawaan: number): number => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : bawaan
}
const teksAman = (v: unknown, bawaan: string): string =>
  typeof v === 'string' ? v : bawaan

/** Gabungkan setingan tersimpan (mungkin sebagian/rusak) dengan bawaan. */
export function normalisasiSetinganTahapAwal(mentah: unknown): SetinganTahapAwal {
  const m = (mentah && typeof mentah === 'object' ? mentah : {}) as Record<string, any>
  const j = (m.nominalJurusanSmk && typeof m.nominalJurusanSmk === 'object' ? m.nominalJurusanSmk : {}) as Record<string, unknown>
  const b = SETINGAN_TAHAP_AWAL_BAWAAN
  return {
    nominalSmp: angkaAman(m.nominalSmp, b.nominalSmp),
    nominalSmk: angkaAman(m.nominalSmk, b.nominalSmk),
    nominalSmpSementara: typeof m.nominalSmpSementara === 'boolean' ? m.nominalSmpSementara : b.nominalSmpSementara,
    nominalJurusanSmk: {
      AKL: angkaAman(j.AKL, 0),
      TBSM: angkaAman(j.TBSM, 0),
      TKJ: angkaAman(j.TKJ, 0)
    },
    batasMode: m.batasMode === 'tanggal' ? 'tanggal' : 'hari',
    batasHari: Math.min(90, Math.max(1, angkaAman(m.batasHari, b.batasHari) || b.batasHari)),
    batasTanggal: /^\d{4}-\d{2}-\d{2}$/.test(String(m.batasTanggal || '')) ? String(m.batasTanggal) : '',
    caraBayar: teksAman(m.caraBayar, b.caraBayar),
    bukti: m.bukti === 'upload' ? 'upload' : 'wa',
    lewatBatas: m.lewatBatas === 'tandai' ? 'tandai' : 'tunggu',
    kirimTagihanOtomatis: typeof m.kirimTagihanOtomatis === 'boolean' ? m.kirimTagihanOtomatis : b.kirimTagihanOtomatis,
    kirimLunasOtomatis: typeof m.kirimLunasOtomatis === 'boolean' ? m.kirimLunasOtomatis : b.kirimLunasOtomatis
  }
}

/** Jurusan SMK dari teks jurusan pendaftaran (singkat maupun nama panjang). */
export function jurusanSingkatSmk(jurusan: string | null | undefined): 'AKL' | 'TBSM' | 'TKJ' | null {
  const j = String(jurusan || '').toUpperCase()
  if (j.includes('AKL') || j.includes('AKUNTANSI')) return 'AKL'
  if (j.includes('TBSM') || j.includes('SEPEDA MOTOR') || j.includes('OTOMOTIF')) return 'TBSM'
  if (j.includes('TKJ') || j.includes('KOMPUTER')) return 'TKJ'
  return null
}

/**
 * Nominal tahap awal satu calon. HANYA paket spmb1 yang boleh menimpa
 * setingan (nominal_1 paket itu = tahap awal sebenarnya, termasuk
 * tambahan_1 calon bila ada). Paket lain (mis. R-2627 reguler) TIDAK
 * dipakai: total Tingkat 1-nya bukan tahap awal.
 */
export function nominalTahapAwal(
  s: SetinganTahapAwal,
  jenjang: string,
  jurusan?: string | null,
  paketCalon?: { kode?: string | null, totalTingkat1?: number | null } | null
): number {
  if (paketCalon?.kode === KODE_PAKET_TAHAP_AWAL && paketCalon.totalTingkat1 && paketCalon.totalTingkat1 > 0) {
    return Math.round(paketCalon.totalTingkat1)
  }
  const key = String(jenjang || '').toUpperCase().startsWith('SMK') ? 'SMK' : 'SMP'
  if (key === 'SMP') return s.nominalSmp
  const singkat = jurusanSingkatSmk(jurusan)
  const khusus = singkat ? s.nominalJurusanSmk[singkat] : 0
  return khusus > 0 ? khusus : s.nominalSmk
}

/**
 * Status lunas tahap awal: pembayaran yang teralokasi ke Tingkat 1 sudah
 * mencapai nominal tahap awal calon (spmb1/setingan) — BUKAN menunggu
 * seluruh tagihan Tingkat 1 paket lain lunas.
 */
export function statusLunasTahapAwal(nominal: number, dibayarTingkat1: number): 'Lunas' | 'Kurang' | 'Belum Bayar' {
  if (nominal > 0 && dibayarTingkat1 >= nominal) return 'Lunas'
  return dibayarTingkat1 > 0 ? 'Kurang' : 'Belum Bayar'
}

export const formatRupiahTahapAwal = (n: number): string =>
  'Rp' + Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')

const fmtTanggalWib = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
})

export function formatTanggalTahapAwal(d: Date): string {
  return Number.isNaN(d.getTime()) ? '' : fmtTanggalWib.format(d)
}

/**
 * Teks {batas_bayar}: mode tanggal tetap memakai tanggal setingan; mode hari
 * menghitung dari tanggal dinyatakan diterima (atau hari ini bila tidak ada).
 */
export function batasBayarTeks(s: SetinganTahapAwal, diterimaAt?: string | Date | null, sekarang = new Date()): string {
  if (s.batasMode === 'tanggal' && s.batasTanggal) {
    // Tanggal kalender WIB: tengah hari UTC agar tidak geser hari.
    return formatTanggalTahapAwal(new Date(`${s.batasTanggal}T12:00:00Z`))
  }
  const awal = diterimaAt ? new Date(diterimaAt) : sekarang
  const dasar = Number.isNaN(awal.getTime()) ? sekarang : awal
  return formatTanggalTahapAwal(new Date(dasar.getTime() + s.batasHari * 86400000))
}

/** Setingan dianggap lengkap bila nominal kedua jenjang > 0 dan cara bayar terisi bukan placeholder. */
export function setinganTahapAwalLengkap(s: SetinganTahapAwal): { lengkap: boolean, kurang: string[] } {
  const kurang: string[] = []
  if (!(s.nominalSmp > 0)) kurang.push('nominal SMP')
  if (!(s.nominalSmk > 0)) kurang.push('nominal SMK')
  const cara = s.caraBayar.trim()
  if (!cara || /placeholder|belum diatur|isi di sini|xxx/i.test(cara)) kurang.push('cara pembayaran')
  if (s.batasMode === 'tanggal' && !s.batasTanggal) kurang.push('tanggal batas bayar')
  return { lengkap: kurang.length === 0, kurang }
}

// Kunci anti-dobel wa_outbox: tagihan & lunas satu kali per calon;
// pengingat boleh diulang paling cepat keesokan harinya.
export const dedupeTagihanTahapAwal = (regId: string) => `${regId}:tahap-awal:tagihan`
export const dedupeLunasTahapAwal = (regId: string) => `${regId}:tahap-awal:lunas`
export const dedupePengingatTahapAwal = (regId: string, sekarang = new Date()) => {
  const wib = new Date(sekarang.getTime() + 7 * 3600000)
  const tgl = `${wib.getUTCFullYear()}-${String(wib.getUTCMonth() + 1).padStart(2, '0')}-${String(wib.getUTCDate()).padStart(2, '0')}`
  return `${regId}:tahap-awal:pengingat:${tgl}`
}

/** Lewat batas bayar? Hanya penandaan — tidak pernah membatalkan pendaftaran. */
export function lewatBatasBayar(s: SetinganTahapAwal, diterimaAt?: string | Date | null, sekarang = new Date()): boolean {
  if (s.batasMode === 'tanggal') {
    if (!s.batasTanggal) return false
    return sekarang.getTime() > new Date(`${s.batasTanggal}T23:59:59+07:00`).getTime()
  }
  if (!diterimaAt) return false
  const awal = new Date(diterimaAt)
  if (Number.isNaN(awal.getTime())) return false
  return sekarang.getTime() > awal.getTime() + s.batasHari * 86400000
}

// Isi bawaan 3 template (sama persis seed SQL 0187). Dipakai server sebagai
// cadangan sebelum SQL dijalankan; sesudahnya versi database yang menang dan
// bisa diubah admin di tab Template Notifikasi WA.
export const TEMPLATE_TAHAP_AWAL_BAWAAN: Record<string, { nama: string, jenis: string, isi: string }> = {
  [KUNCI_TPL_TAGIHAN]: {
    nama: 'Tagihan Pembayaran Tahap Awal',
    jenis: 'Sistem (otomatis)',
    isi: `Assalamu'alaikum Bapak/Ibu {nama_wali}.

Alhamdulillah, ananda {nama_anak} ({no_pendaftaran}) dinyatakan diterima di {jenjang} {jurusan} Tahun Ajaran 2027/2028.

Untuk mengamankan kursi ananda dan mengaktifkan akses Parent Portal, mohon Bapak/Ibu menyelesaikan Pembayaran Tahap Awal sebesar {nominal_tahap_awal} paling lambat {batas_bayar}.

Cara pembayaran: {cara_bayar}
Setelah transfer, mohon kirimkan bukti pembayaran ke nomor admin ini dengan menyebutkan nomor pendaftaran {no_pendaftaran}.

Pembayaran tahap awal ini menjadi tanda kesungguhan Bapak/Ibu dan ananda untuk bergabung di {jenjang} Darqia. Setelah pembayaran terverifikasi, kami akan mengirimkan akses Parent Portal untuk memantau administrasi dan perkembangan ananda.

Apabila ada kendala terkait pembayaran, silakan hubungi admin. Terima kasih atas kepercayaan Bapak/Ibu.

Wassalamu'alaikum warahmatullahi wabarakatuh.
Panitia SPMB {jenjang} Darqia`
  },
  [KUNCI_TPL_PENGINGAT]: {
    nama: 'Pengingat Pembayaran Tahap Awal',
    jenis: 'Pengingat',
    isi: `Assalamu'alaikum Bapak/Ibu {nama_wali}.

Kami mengingatkan Pembayaran Tahap Awal ananda {nama_anak} ({no_pendaftaran}) sebesar {nominal_tahap_awal} dengan batas akhir {batas_bayar}.

Setelah pembayaran lunas dan terverifikasi, akses Parent Portal Bapak/Ibu akan kami aktifkan dan kursi ananda di {jenjang} {jurusan} resmi diamankan.

Cara pembayaran: {cara_bayar}
Mohon kirim bukti pembayaran ke nomor admin ini setelah transfer.

Apabila Bapak/Ibu sudah melakukan pembayaran, abaikan pesan ini atau kirimkan buktinya agar segera kami verifikasi. Terima kasih.

Panitia SPMB {jenjang} Darqia`
  },
  [KUNCI_TPL_LUNAS]: {
    nama: 'Pembayaran Tahap Awal Lunas — Akses Portal Orang Tua',
    jenis: 'Sistem (otomatis)',
    isi: `Assalamu'alaikum Bapak/Ibu {nama_wali}.

Alhamdulillah, Pembayaran Tahap Awal ananda {nama_anak} ({no_pendaftaran}) sebesar {nominal_tahap_awal} telah kami terima dan terverifikasi pada {tanggal_bayar}.

Dengan ini ananda resmi terdaftar sebagai calon siswa {jenjang} {jurusan} Tahun Ajaran 2027/2028, dan akses Parent Portal Bapak/Ibu sudah aktif.

Alamat portal: {link_portal}
Masuk dengan NISN: {nisn}
Kata sandi sementara: {kata_sandi}

Mohon ganti kata sandi saat pertama kali masuk dan jangan dibagikan kepada siapa pun. Melalui Parent Portal, Bapak/Ibu dapat memantau tagihan administrasi, pengumuman, dan perkembangan ananda.

Terima kasih atas kepercayaan Bapak/Ibu kepada {jenjang} Darqia. Kami nantikan ananda di tahun ajaran baru.

Wassalamu'alaikum warahmatullahi wabarakatuh.
Panitia SPMB {jenjang} Darqia`
  }
}
