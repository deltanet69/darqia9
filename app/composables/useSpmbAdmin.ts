// Lapisan data Manajemen SPMB AdminV2.
//
// Sumber data fase ini = localStorage 'spmb27_regs' yang SAMA dengan yang
// ditulis formulir pendaftaran publik (useSpmbForm) — jadi data yang tampil
// di admin adalah data asli input orang tua/wali, bukan salinan kedua.
// Pendaftaran manual oleh admin TU ditulis ke array yang sama (via: 'Manual').
// Saat database SPMB disiapkan, hanya isi composable ini yang diganti ke API;
// komponen tidak berubah.
//
// Kontrak data publik hanya menyimpan TTL gabungan (s_ttl/o_ttl). Di sini
// setiap record dinormalisasi: tempat & tanggal lahir selalu tersedia sebagai
// field terpisah (dari field eksplisit bila ada, atau diurai dari s_ttl).

export const SPMB_STORAGE_KEY = 'spmb27_regs'
export const SPMB_KUOTA_KEY = 'spmb27_kuota'
export const SPMB_ROMBEL_KEY = 'spmb27_rombel'
export const SPMB_BIAYA = 'Rp50.000'
export const SPMB_TAHUN_AJARAN = '2027/2028'

// Pengelompokan jurusan SMK per bidang keahlian. Keputusan owner 24 Desember 2026:
// SPMB SMK hanya membuka 3 jurusan — AKL, TBSM, TKJ.
export const SPMB_JURUSAN_GRUP_SMK = [
  {
    grup: 'Bisnis & Manajemen',
    jurusan: [
      { singkat: 'AKL', nama: 'Akuntansi dan Keuangan Lembaga' }
    ]
  },
  {
    grup: 'Teknik Otomotif',
    jurusan: [
      { singkat: 'TBSM', nama: 'Teknik dan Bisnis Sepeda Motor' }
    ]
  },
  {
    grup: 'Teknologi Informasi & Komunikasi',
    jurusan: [
      { singkat: 'TKJ', nama: 'Teknik Komputer & Jaringan' }
    ]
  }
] as const

export const SPMB_JURUSAN_SMK = SPMB_JURUSAN_GRUP_SMK.flatMap(g => g.jurusan.map(j => j.nama))

// Jurusan yang sudah tidak dibuka -> jurusan penggantinya (keputusan owner 24 Desember 2026).
// Data lama di database dipindah lewat SQL 0188; pemetaan ini menjaga salinan lama
// (localStorage admin, file Excel lama) tidak menghidupkan lagi jurusan yang sudah ditutup.
export const SPMB_JURUSAN_LAMA_KE_BARU: Record<string, string> = {
  'Otomatisasi dan Tata Kelola Perkantoran': 'Akuntansi dan Keuangan Lembaga',
  OTKP: 'Akuntansi dan Keuangan Lembaga',
  'Teknik Kendaraan Ringan': 'Teknik dan Bisnis Sepeda Motor',
  TKR: 'Teknik dan Bisnis Sepeda Motor',
  'Desain Komunikasi Visual': 'Teknik Komputer & Jaringan',
  DKV: 'Teknik Komputer & Jaringan'
}

/** Nama jurusan lama -> penggantinya; nilai lain (termasuk minat SMP) dibiarkan apa adanya. */
export function kanonJurusanSpmb(v: string): string {
  return SPMB_JURUSAN_LAMA_KE_BARU[(v || '').trim()] ?? v
}

// Pilihan minat SMP; disimpan di kolom `jurusan` yang sama dengan SMK.
export const SPMB_MINAT_SMP = ['Unggul Bahasa', 'Tahfidz Qur\'an', 'ICT'] as const

export const SPMB_DOKUMEN_LABEL: Record<string, string> = {
  kk: 'Kartu Keluarga (KK)',
  akta: 'Akta Kelahiran Siswa',
  ktp: 'KTP Orang Tua / Wali',
  ktp_ayah: 'KTP Ayah',
  ktp_ibu: 'KTP Ibu',
  ktp_wali: 'KTP Wali',
  ijazah: 'Ijazah/SKL (Surat Keterangan Lulus)',
  foto: 'Pas Foto Siswa'
}
// 'ktp' = formulir lama (satu KTP orang tua/wali), tampil hanya bila ada.
export const SPMB_DOKUMEN_URUTAN = ['kk', 'akta', 'ktp', 'ktp_ayah', 'ktp_ibu', 'ktp_wali', 'ijazah', 'foto'] as const

export const SPMB_STATUS = [
  'Menunggu verifikasi',
  'Pembayaran terverifikasi',
  'Diterima',
  'Ditolak'
] as const
export type SpmbStatus = (typeof SPMB_STATUS)[number]

export type SpmbJenjangKey = 'SMP' | 'SMK'

export interface SpmbRombel {
  nama: string
  jurusan?: string
  kap: number
}

export interface SpmbAdminRecord {
  id: string
  jenjang: string
  jurusan: string
  s_nama: string
  s_nisn: string
  s_jk: string
  s_ttl: string
  s_tempat: string
  s_tgl: string
  s_hp: string
  s_email: string
  s_sekolah: string
  s_alsekolah: string
  o_nama: string
  o_hub: string
  o_nik: string
  o_hp: string
  o_email: string
  o_ttl: string
  o_tempat: string
  o_tgl: string
  o_alamat: string
  ot_nama: string
  ot_hub: string
  ot_nik: string
  ot_hp: string
  ot_email: string
  ot_ttl: string
  ot_tempat: string
  ot_tgl: string
  ot_alamat: string
  waktu: string
  status: SpmbStatus
  via: 'Online' | 'Manual'
  oleh: string
  metode: string
  bukti: string
  kelas: string
  nis: string
  deleted: boolean
  bukti_path?: string
  token_tes?: string
  dokumen?: Record<string, string>
  // Formulir lengkap (migrasi 0109) — kosong untuk pendaftaran lama & manual.
  s_nik?: string
  s_status_anak?: string
  s_anak_ke?: number | null
  s_jml_saudara?: number | null
  s_agama?: string
  s_ukuran_baju?: string
  sekolah_asal?: Record<string, unknown> | null
  ayah?: Record<string, unknown> | null
  ibu?: Record<string, unknown> | null
  wali?: Record<string, unknown> | null
  wali_sumber?: string
  notif_ke?: string
  keputusan_tes?: string
  gelombang?: number | null
}

const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
const BULAN_SINGKAT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** 'Bekasi, 14 Maret 2011' -> { tempat: 'Bekasi', tgl: '2011-03-14' } */
export function parseTtl(ttl: string): { tempat: string; tgl: string } {
  const teks = (ttl || '').trim()
  const idx = teks.lastIndexOf(', ')
  if (idx < 0) return { tempat: teks, tgl: '' }
  const tempat = teks.slice(0, idx).trim()
  const bagian = teks.slice(idx + 2).trim().split(/\s+/)
  if (bagian.length !== 3) return { tempat, tgl: '' }
  const hari = parseInt(bagian[0], 10)
  const bulan = BULAN_PANJANG.indexOf(bagian[1])
  const tahun = parseInt(bagian[2], 10)
  if (!hari || bulan < 0 || !tahun) return { tempat, tgl: '' }
  const mm = String(bulan + 1).padStart(2, '0')
  const dd = String(hari).padStart(2, '0')
  return { tempat, tgl: `${tahun}-${mm}-${dd}` }
}

/** Kebalikan parseTtl — format yang sama dengan formulir publik. */
export function gabungTtl(tempat: string, tglIso: string): string {
  const t = fmtTanggalPanjang(tglIso)
  if (!tempat) return t
  if (!tglIso) return tempat
  return `${tempat}, ${t}`
}

/** '2011-03-14' -> '14 Maret 2011' */
export function fmtTanggalPanjang(iso: string): string {
  if (!iso) return '-'
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso)
  if (Number.isNaN(d.getTime())) return iso
  return `${d.getDate()} ${BULAN_PANJANG[d.getMonth()]} ${d.getFullYear()}`
}

/** ISO datetime -> '28 Okt 2026, 09.14' */
export function fmtWaktuSpmb(iso: string): string {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getDate()} ${BULAN_SINGKAT[d.getMonth()]} ${d.getFullYear()}, ${hh}.${mm}`
}

export function jenjangKeyDari(r: { jenjang: string }): SpmbJenjangKey {
  return (r.jenjang || '').toUpperCase().startsWith('SMK') ? 'SMK' : 'SMP'
}

export function namaJenjangPenuh(key: SpmbJenjangKey): string {
  return key === 'SMK' ? 'SMK IT Attaqwa 9' : 'SMP IT Bina Cendekia Assalam'
}

function kanonStatus(s: string): SpmbStatus {
  const t = (s || '').trim().toLowerCase()
  if (t === 'pembayaran terverifikasi') return 'Pembayaran terverifikasi'
  if (t === 'diterima') return 'Diterima'
  if (t === 'ditolak') return 'Ditolak'
  return 'Menunggu verifikasi'
}

/** Samakan bentuk record mentah (dari formulir publik / input manual) ke bentuk admin. */
export function normalizeRecord(raw: Record<string, unknown>): SpmbAdminRecord {
  const str = (k: string) => (typeof raw[k] === 'string' ? (raw[k] as string) : '')
  const sTtl = str('s_ttl')
  const oTtl = str('o_ttl')
  const sPisah = str('s_tempat') && str('s_tgl') ? { tempat: str('s_tempat'), tgl: str('s_tgl') } : parseTtl(sTtl)
  const oPisah = str('o_tempat') && str('o_tgl') ? { tempat: str('o_tempat'), tgl: str('o_tgl') } : parseTtl(oTtl)
  const otTtl = str('ot_ttl')
  const otPisah = str('ot_tempat') && str('ot_tgl') ? { tempat: str('ot_tempat'), tgl: str('ot_tgl') } : parseTtl(otTtl)
  return {
    id: str('id'),
    jenjang: str('jenjang'),
    jurusan: kanonJurusanSpmb(str('jurusan')),
    s_nama: str('s_nama'),
    s_nisn: str('s_nisn'),
    s_jk: str('s_jk'),
    s_ttl: sTtl || gabungTtl(sPisah.tempat, sPisah.tgl),
    s_tempat: sPisah.tempat,
    s_tgl: sPisah.tgl,
    s_hp: str('s_hp'),
    s_email: str('s_email'),
    s_sekolah: str('s_sekolah'),
    s_alsekolah: str('s_alsekolah'),
    o_nama: str('o_nama'),
    o_hub: str('o_hub'),
    o_nik: str('o_nik'),
    o_hp: str('o_hp'),
    o_email: str('o_email'),
    o_ttl: oTtl || gabungTtl(oPisah.tempat, oPisah.tgl),
    o_tempat: oPisah.tempat,
    o_tgl: oPisah.tgl,
    o_alamat: str('o_alamat'),
    ot_nama: str('ot_nama'),
    ot_hub: str('ot_hub'),
    ot_nik: str('ot_nik'),
    ot_hp: str('ot_hp'),
    ot_email: str('ot_email'),
    ot_ttl: otTtl || gabungTtl(otPisah.tempat, otPisah.tgl),
    ot_tempat: otPisah.tempat,
    ot_tgl: otPisah.tgl,
    ot_alamat: str('ot_alamat'),
    waktu: str('waktu'),
    status: kanonStatus(str('status')),
    via: str('via') === 'Manual' ? 'Manual' : 'Online',
    oleh: str('oleh'),
    metode: str('metode'),
    bukti: str('bukti'),
    kelas: str('kelas'),
    nis: str('nis'),
    deleted: raw.deleted === true,
    bukti_path: str('bukti_path'),
    token_tes: str('token_tes'),
    dokumen: dokumenDariRaw(raw.dokumen),
    s_nik: str('s_nik'),
    s_status_anak: str('s_status_anak'),
    s_anak_ke: typeof raw.s_anak_ke === 'number' ? raw.s_anak_ke : null,
    s_jml_saudara: typeof raw.s_jml_saudara === 'number' ? raw.s_jml_saudara : null,
    s_agama: str('s_agama'),
    s_ukuran_baju: str('s_ukuran_baju'),
    sekolah_asal: objek(raw.sekolah_asal),
    ayah: objek(raw.ayah),
    ibu: objek(raw.ibu),
    wali: objek(raw.wali),
    wali_sumber: str('wali_sumber'),
    notif_ke: str('notif_ke'),
    keputusan_tes: str('keputusan_tes'),
    gelombang: typeof raw.gelombang === 'number' ? raw.gelombang : null
  }
}

const objek = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)

function dokumenDariRaw(v: unknown): Record<string, string> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const hasil: Record<string, string> = {}
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (typeof val === 'string' && val) hasil[k] = val
  }
  return hasil
}

const strKolom = (row: Record<string, unknown>, k: string) => (typeof row[k] === 'string' ? (row[k] as string) : '')

/** Baris tabel spmb_registrations -> record admin. */
export function recordDariRow(row: Record<string, unknown>): SpmbAdminRecord {
  const pre: Record<string, unknown> = { ...row }
  pre.waktu = strKolom(row, 'created_at')
  pre.deleted = row.deleted_at != null
  const path = strKolom(row, 'bukti_path')
  pre.bukti = path ? path.split('/').pop() || path : strKolom(row, 'bukti')
  const r = normalizeRecord(pre)
  r.bukti_path = path
  return r
}

/** Record admin -> baris tabel spmb_registrations (untuk upsert). */
export function recordKeRow(r: SpmbAdminRecord): Record<string, unknown> {
  return {
    id: r.id,
    jenjang: r.jenjang,
    jurusan: r.jurusan || null,
    s_nama: r.s_nama,
    s_nisn: r.s_nisn,
    s_jk: r.s_jk || null,
    s_tempat: r.s_tempat || null,
    s_tgl: r.s_tgl || null,
    s_hp: r.s_hp || null,
    s_email: r.s_email || null,
    s_sekolah: r.s_sekolah || null,
    s_alsekolah: r.s_alsekolah || null,
    o_nama: r.o_nama || null,
    o_hub: r.o_hub || null,
    o_nik: r.o_nik || null,
    o_hp: r.o_hp || null,
    o_email: r.o_email || null,
    o_tempat: r.o_tempat || null,
    o_tgl: r.o_tgl || null,
    o_alamat: r.o_alamat || null,
    ...(r.ot_nama || r.ot_hub || r.ot_nik || r.ot_hp || r.ot_email || r.ot_tempat || r.ot_tgl || r.ot_alamat
      ? {
          ot_nama: r.ot_nama || null,
          ot_hub: r.ot_hub || null,
          ot_nik: r.ot_nik || null,
          ot_hp: r.ot_hp || null,
          ot_email: r.ot_email || null,
          ot_tempat: r.ot_tempat || null,
          ot_tgl: r.ot_tgl || null,
          ot_alamat: r.ot_alamat || null
        }
      : {}),
    ...(r.s_nik !== undefined ? { s_nik: r.s_nik || null } : {}),
    ...(r.s_status_anak !== undefined ? { s_status_anak: r.s_status_anak || null } : {}),
    ...(r.s_anak_ke !== undefined ? { s_anak_ke: r.s_anak_ke } : {}),
    ...(r.s_jml_saudara !== undefined ? { s_jml_saudara: r.s_jml_saudara } : {}),
    ...(r.s_agama !== undefined ? { s_agama: r.s_agama || null } : {}),
    ...(r.s_ukuran_baju !== undefined ? { s_ukuran_baju: r.s_ukuran_baju || null } : {}),
    ...(r.sekolah_asal !== undefined ? { sekolah_asal: r.sekolah_asal } : {}),
    ...(r.ayah !== undefined ? { ayah: r.ayah } : {}),
    ...(r.ibu !== undefined ? { ibu: r.ibu } : {}),
    ...(r.wali !== undefined ? { wali: r.wali } : {}),
    ...(r.wali_sumber !== undefined ? { wali_sumber: r.wali_sumber || null } : {}),
    ...(r.notif_ke !== undefined ? { notif_ke: r.notif_ke || null } : {}),
    ...(r.dokumen !== undefined ? { dokumen: r.dokumen } : {}),
    via: r.via,
    oleh: r.oleh || null,
    metode: r.metode || null,
    bukti_path: r.bukti_path || null,
    status: r.status,
    kelas: r.kelas || null,
    nis: r.nis || null,
    deleted_at: r.deleted ? new Date().toISOString() : null
  }
}

export function samarNik(nik: string): string {
  if (!nik || nik.length < 8) return nik || '-'
  return `${nik.slice(0, 4)}••••••••••${nik.slice(-2)}`
}

const HURUF_ID = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function genSpmbId(key: SpmbJenjangKey, sudahAda: Set<string>): string {
  let id = ''
  do {
    let acak = ''
    for (let i = 0; i < 6; i++) acak += HURUF_ID[Math.floor(Math.random() * HURUF_ID.length)]
    id = `SPMB27-${key}-${acak}`
  } while (sudahAda.has(id))
  return id
}

export interface SpmbInputManual {
  s_nama: string
  s_nisn: string
  s_jk: string
  s_tempat: string
  s_tgl: string
  s_hp: string
  s_email: string
  s_sekolah: string
  s_alsekolah: string
  jurusan: string
  o_nama: string
  o_hub: string
  o_nik: string
  o_hp: string
  o_email: string
  o_tempat: string
  o_tgl: string
  o_alamat: string
  ot_nama: string
  ot_hub: string
  ot_nik: string
  ot_hp: string
  ot_email: string
  ot_tempat: string
  ot_tgl: string
  ot_alamat: string
  metode: string
  bukti: string
}

const emailOk = (v: string) => !v || v === '-' || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)

/** Validasi input manual — aturan yang sama dengan formulir publik + keunikan NISN per jenjang. */
export function validasiManual(input: SpmbInputManual, key: SpmbJenjangKey, records: SpmbAdminRecord[], abaikanId = '', buktiWajib = true): string {
  if (!input.s_nama.trim()) return 'Nama lengkap siswa wajib diisi.'
  if (!/^\d{10}$/.test(input.s_nisn)) return 'NISN harus tepat 10 digit angka.'
  const duplikat = records.some(r => !r.deleted && r.id !== abaikanId && jenjangKeyDari(r) === key && r.s_nisn === input.s_nisn)
  if (duplikat) return `NISN ${input.s_nisn} sudah terdaftar di jenjang ini. Periksa kembali — satu NISN hanya boleh satu pendaftaran.`
  if (!input.s_jk) return 'Jenis kelamin wajib dipilih.'
  if (key === 'SMK' && !(SPMB_JURUSAN_SMK as readonly string[]).includes(input.jurusan)) return 'Pilihan jurusan wajib dipilih.'
  if (!input.s_tempat.trim() || !input.s_tgl) return 'Tempat dan tanggal lahir siswa wajib diisi.'
  if (input.s_hp && input.s_hp !== '-' && !/^08\d{7,12}$/.test(input.s_hp)) return 'No. HP siswa tidak valid (awali 08).'
  if (!emailOk(input.s_email)) return 'Email aktif siswa tidak valid.'
  if (!input.s_sekolah.trim()) return 'Nama sekolah asal wajib diisi.'
  if (!input.s_alsekolah.trim()) return 'Alamat sekolah asal wajib diisi.'
  if (!input.o_nama.trim()) return 'Nama lengkap wali wajib diisi.'
  if (!['Ayah', 'Ibu', 'Wali'].includes(input.o_hub)) return 'Hubungan dengan siswa wajib dipilih.'
  if (!/^\d{16}$/.test(input.o_nik)) return 'NIK wali harus tepat 16 digit angka.'
  if (!/^08\d{7,12}$/.test(input.o_hp)) return 'No. HP/WA wali wajib diisi dan diawali 08.'
  if (!emailOk(input.o_email)) return 'Email aktif wali tidak valid.'
  if (!input.o_tempat.trim() || !input.o_tgl) return 'Tempat dan tanggal lahir wali wajib diisi.'
  if (!input.o_alamat.trim()) return 'Alamat tinggal wali wajib diisi.'
  if (input.ot_nik && !/^\d{16}$/.test(input.ot_nik)) return 'NIK orang tua kandung harus tepat 16 digit angka bila diisi.'
  if (input.ot_hp && !/^08\d{7,12}$/.test(input.ot_hp)) return 'No. HP/WA orang tua kandung tidak valid bila diisi.'
  if (!emailOk(input.ot_email)) return 'Email orang tua kandung tidak valid.'
  if (buktiWajib && !input.bukti) return 'Bukti pembayaran wajib diupload untuk semua metode pembayaran (untuk tunai di sekolah: foto kwitansi dari TU).'
  return ''
}

/** Teks pekerjaan dengan isian manual "Pekerja Lainnya". */
export const pekerjaanOrtu = (o: Record<string, unknown> | null | undefined) =>
  !o ? '' : (o.pekerjaan === 'Pekerja Lainnya' && o.pekerjaan_lain ? `Lainnya: ${o.pekerjaan_lain}` : String(o.pekerjaan || ''))

/** Alamat lengkap ayah/ibu/wali/sekolah asal dari kolom jsonb. */
export const alamatOrtu = (o: Record<string, unknown> | null | undefined) => {
  if (!o) return ''
  const wil = [o.desa_kelurahan, o.kecamatan && `Kec. ${o.kecamatan}`, o.kabupaten_kota, o.provinsi].filter(Boolean).join(', ')
  return [o.alamat ?? o.alamat_jalan, wil].filter(Boolean).join(', ') + (o.kode_pos ? ` ${o.kode_pos}` : '')
}

const KOLOM_ORTU = ['Nama', 'Hubungan', 'NIK', 'No KK', 'Tempat Lahir', 'Tanggal Lahir', 'Email', 'WhatsApp', 'Pendidikan', 'Pekerjaan', 'Penghasilan', 'Alamat']
const isiOrtu = (o: Record<string, unknown> | null | undefined) => {
  const v = (k: string) => String(o?.[k] ?? '')
  return o ? [v('nama'), v('hubungan'), v('nik'), v('no_kk'), v('tempat_lahir'), fmtTanggalPanjang(v('tgl_lahir')), v('email'), v('wa'), v('pendidikan'), pekerjaanOrtu(o), v('penghasilan'), alamatOrtu(o)] : KOLOM_ORTU.map(() => '')
}

/** Daftar label dokumen yang sudah diunggah, termasuk bukti pembayaran. */
export const dokumenTerunggah = (x: SpmbAdminRecord) =>
  [...(x.bukti_path ? ['Bukti Pembayaran'] : []), ...Object.keys(x.dokumen || {}).map(k => SPMB_DOKUMEN_LABEL[k] || k)].join(', ')

/** Semua kolom pendaftar (dipakai ekspor CSV dan Excel lengkap). */
export function aoaSpmbLengkap(records: SpmbAdminRecord[]): Array<Array<string | number>> {
  const head = ['ID', 'Sumber', 'Diinput Oleh', 'Nama Siswa', 'NISN', 'NIK Siswa', 'Jenis Kelamin', 'Tempat Lahir Siswa', 'Tanggal Lahir Siswa', 'Agama', 'Status Anak', 'Anak Ke', 'Jumlah Saudara', 'Ukuran Baju', 'HP Siswa', 'Email Siswa', 'Asal Sekolah', 'NPSN Sekolah Asal', 'NSM Sekolah Asal', 'Alamat Sekolah', 'Jurusan', 'Nama Penerima Notifikasi', 'Hubungan', 'NIK Penerima Notifikasi', 'HP/WA Notifikasi', 'Email Penerima Notifikasi', 'Tempat Lahir Penerima', 'Tanggal Lahir Penerima', 'Alamat Penerima', ...KOLOM_ORTU.map(k => `Ayah - ${k}`), ...KOLOM_ORTU.map(k => `Ibu - ${k}`), 'Wali', ...KOLOM_ORTU.map(k => `Wali - ${k}`), 'Nama Orang Tua Kandung', 'Hubungan Ortu', 'NIK Ortu', 'HP Ortu', 'Email Ortu', 'Tempat Lahir Ortu', 'Tanggal Lahir Ortu', 'Alamat Ortu', 'Metode Bayar', 'Waktu Daftar', 'Gelombang', 'Status', 'Keputusan Tes', 'Kelas Penempatan', 'NIS', 'Dokumen Terunggah']
  const waliTeks: Record<string, string> = { ayah: 'Sama dengan Ayah', ibu: 'Sama dengan Ibu', lain: 'Orang lain' }
  const rows = records.map(x => [x.id, x.via, x.oleh || '—', x.s_nama, x.s_nisn, x.s_nik || '', x.s_jk, x.s_tempat, fmtTanggalPanjang(x.s_tgl), x.s_agama || '', x.s_status_anak || '', x.s_anak_ke ?? '', x.s_jml_saudara ?? '', x.s_ukuran_baju || '', x.s_hp, x.s_email, x.s_sekolah, String(x.sekolah_asal?.npsn ?? ''), String(x.sekolah_asal?.nsm ?? ''), x.s_alsekolah, x.jurusan || '-', x.o_nama, x.o_hub, x.o_nik, x.o_hp, x.o_email, x.o_tempat, fmtTanggalPanjang(x.o_tgl), x.o_alamat, ...isiOrtu(x.ayah), ...isiOrtu(x.ibu), waliTeks[x.wali_sumber || ''] || '', ...isiOrtu(x.wali), x.ot_nama, x.ot_hub, x.ot_nik, x.ot_hp, x.ot_email, x.ot_tempat, fmtTanggalPanjang(x.ot_tgl), x.ot_alamat, x.metode || '-', x.waktu, x.gelombang ?? '', x.status, x.keputusan_tes || '', x.kelas || '-', x.nis || '-', dokumenTerunggah(x)])
  return [head, ...rows]
}

export function csvSpmb(records: SpmbAdminRecord[]): string {
  return aoaSpmbLengkap(records).map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\n')
}

export function rombelBawaan(): Record<SpmbJenjangKey, SpmbRombel[]> {
  return {
    SMK: [
      { nama: 'X AKL 1', jurusan: 'Akuntansi dan Keuangan Lembaga', kap: 36 },
      { nama: 'X TBSM 1', jurusan: 'Teknik dan Bisnis Sepeda Motor', kap: 36 },
      { nama: 'X TKJ 1', jurusan: 'Teknik Komputer & Jaringan', kap: 36 },
      { nama: 'X TKJ 2', jurusan: 'Teknik Komputer & Jaringan', kap: 36 }
    ],
    SMP: [
      { nama: 'VII A', kap: 32 },
      { nama: 'VII B', kap: 32 },
      { nama: 'VII C', kap: 32 }
    ]
  }
}

/** Buang rombel SMK jurusan yang sudah tidak dibuka dari setting tersimpan. */
function saringRombelJurusanLama(rb: Record<SpmbJenjangKey, SpmbRombel[]>): Record<SpmbJenjangKey, SpmbRombel[]> {
  return {
    ...rb,
    SMK: (rb.SMK || []).filter(r => !(r.jurusan && r.jurusan in SPMB_JURUSAN_LAMA_KE_BARU))
  }
}

export function useSpmbAdmin() {
  const records = useState<SpmbAdminRecord[]>('spmb-admin-records', () => [])
  const termuat = useState<boolean>('spmb-admin-termuat', () => false)
  const kuota = useState<Record<SpmbJenjangKey, number>>('spmb-admin-kuota', () => ({ SMP: 150, SMK: 150 }))
  const rombel = useState<Record<SpmbJenjangKey, SpmbRombel[]>>('spmb-admin-rombel', () => rombelBawaan())

  function muat() {
    if (termuat.value || typeof localStorage === 'undefined') return
    try {
      const mentah = JSON.parse(localStorage.getItem(SPMB_STORAGE_KEY) || '[]') as Record<string, unknown>[]
      records.value = mentah.map(normalizeRecord)
    } catch { records.value = [] }
    try {
      const k = JSON.parse(localStorage.getItem(SPMB_KUOTA_KEY) || 'null') as Record<SpmbJenjangKey, number> | null
      if (k && typeof k.SMP === 'number' && typeof k.SMK === 'number') kuota.value = k
    } catch { /* abaikan */ }
    try {
      const rb = JSON.parse(localStorage.getItem(SPMB_ROMBEL_KEY) || 'null') as Record<SpmbJenjangKey, SpmbRombel[]> | null
      if (rb && Array.isArray(rb.SMP) && Array.isArray(rb.SMK)) rombel.value = saringRombelJurusanLama(rb)
    } catch { /* abaikan */ }
    termuat.value = true
    void muatDariDb()
  }

  // Database pusat adalah satu-satunya sumber bila terbaca: salinan lokal ditimpa,
  // agar data yang sudah dihapus di database tidak muncul lagi di browser lain.
  // Data lokal hanya dipakai saat database tidak terjangkau.
  async function muatDariDb() {
    try {
      const supabase = useSupabaseClient()
      const { data, error } = await supabase
        .from('spmb_registrations')
        .select('*')
        .order('created_at', { ascending: false })
      if (!error && data) {
        records.value = (data as Record<string, unknown>[]).map(recordDariRow)
        simpan()
      }
      const { data: st } = await supabase.from('spmb_settings').select('key, value')
      if (st) {
        for (const row of st as { key: string; value: unknown }[]) {
          if (row.key === 'kuota' && row.value && typeof row.value === 'object') kuota.value = row.value as Record<SpmbJenjangKey, number>
          if (row.key === 'rombel' && row.value && typeof row.value === 'object') rombel.value = saringRombelJurusanLama(row.value as Record<SpmbJenjangKey, SpmbRombel[]>)
        }
      }
    } catch { /* tetap memakai data lokal */ }
  }

  // Tulis satu record ke database (insert bila baru, update bila sudah ada).
  // Mengembalikan true hanya bila database benar-benar menerima tulisan.
  async function simpanRecordDb(r: SpmbAdminRecord): Promise<boolean> {
    try {
      const supabase = useSupabaseClient()
      const { error } = await supabase.from('spmb_registrations').upsert(recordKeRow(r), { onConflict: 'id' })
      if (error) {
        console.warn('SPMB admin: gagal menulis ke database.', error.message)
        return false
      }
      return true
    } catch {
      return false
    }
  }

  function simpan() {
    if (typeof localStorage === 'undefined') return
    try { localStorage.setItem(SPMB_STORAGE_KEY, JSON.stringify(records.value)) } catch { /* abaikan */ }
  }

  function simpanPengaturan() {
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(SPMB_KUOTA_KEY, JSON.stringify(kuota.value))
        localStorage.setItem(SPMB_ROMBEL_KEY, JSON.stringify(rombel.value))
      } catch { /* abaikan */ }
    }
    void (async () => {
      try {
        const supabase = useSupabaseClient()
        await supabase.from('spmb_settings').upsert([
          { key: 'kuota', value: kuota.value },
          { key: 'rombel', value: rombel.value }
        ], { onConflict: 'key' })
      } catch { /* abaikan */ }
    })()
  }

  return { records, termuat, kuota, rombel, muat, muatDariDb, simpan, simpanPengaturan, simpanRecordDb }
}
