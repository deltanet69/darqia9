// Sesi Portal Orang Tua: cookie httpOnly berisi token acak; database hanya menyimpan sha256-nya (parent_sessions).
// Semua data dibaca lewat service role di server, dan siswa SELALU diambil dari sesi, tidak pernah dari body/query.
import { serverSupabaseServiceRole } from '#supabase/server'
import type { H3Event } from 'h3'
import { createHash, randomBytes } from 'node:crypto'
import { jenjangHost } from '../../app/composables/domainCore'
import { catatLogServer } from './catatLogServer'
import { muatTagihanOrtu } from './ortuData'
import { KUNCI_SETINGAN_TAHAP_AWAL, nominalTahapAwal, normalisasiSetinganTahapAwal, statusLunasTahapAwal } from '../../app/utils/spmbTahapAwalCore'
import { KOLOM_LENGKAP, kekuranganSpmb } from '../../app/utils/spmbLengkap'
import { KOLOM_BARU_0163, KOLOM_BARU_0164, KOLOM_MASTER, kekuranganMaster, tinggalDenganOrtu } from '../../app/utils/dataMasterSiswa'

export const COOKIE_ORTU = 'ortu_sesi'
const UMUR_DETIK = 12 * 3600

export const klienOrtu = (event: H3Event): any => {
  try { return serverSupabaseServiceRole(event) } catch {
    throw createError({ statusCode: 500, statusMessage: 'Secret key Supabase belum dikonfigurasi di server.' })
  }
}

// Jenjang pemilik domain parent.<sekolah>; null di localhost/staging (jenjang lalu diambil dari body login).
export const jenjangDomainOrtu = (event: H3Event): 'SMP' | 'SMK' | null => {
  const j = jenjangHost(getRequestHost(event, { xForwardedHost: true }).split(':')[0] || '')
  return j ? (j.toUpperCase() as 'SMP' | 'SMK') : null
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export async function buatSesiOrtu(event: H3Event, db: any, studentId: string) {
  const token = randomBytes(32).toString('base64url')
  const { error } = await db.from('parent_sessions').insert({
    token_hash: hashToken(token), student_id: studentId, expires_at: new Date(Date.now() + UMUR_DETIK * 1000).toISOString()
  })
  if (error) throw createError({ statusCode: 500, statusMessage: 'Sesi gagal dibuat. Coba lagi sebentar lagi.' })
  // Bersihkan sesi kedaluwarsa sesekali, tanpa menunggu hasilnya.
  if (Math.random() < 0.05) db.from('parent_sessions').delete().lt('expires_at', new Date().toISOString()).then(() => {}, () => {})
  setCookie(event, COOKIE_ORTU, token, { httpOnly: true, secure: !import.meta.dev, sameSite: 'lax', path: '/', maxAge: UMUR_DETIK })
}

export async function hapusSesiOrtu(event: H3Event) {
  const token = getCookie(event, COOKIE_ORTU)
  deleteCookie(event, COOKIE_ORTU, { path: '/' })
  if (token) await klienOrtu(event).from('parent_sessions').delete().eq('token_hash', hashToken(token))
}

export interface SesiOrtu {
  studentId: string
  nis: string
  nama: string
  grade: 'SMP' | 'SMK'
  tokenHash: string
  wajibGanti: boolean
  wajibLengkapi: boolean
  wajibLengkapiMaster: boolean
  kekuranganMaster: string[]
}

// Satu baris siswa kolom wajib master saja. Toleran migrasi 0163/0164 belum
// jalan: turun bertingkat — tanpa kolom 0164, lalu tanpa 0163+0164 (field baru
// lalu tidak diwajibkan sampai migrasinya dijalankan user).
export async function muatBarisMaster(db: any, studentId: string): Promise<{ siswa: any, kolomAda: string[] }> {
  const semua = KOLOM_MASTER.split(', ')
  const tingkat = [semua, semua.filter(k => !KOLOM_BARU_0164.includes(k)),
    semua.filter(k => !KOLOM_BARU_0164.includes(k) && !KOLOM_BARU_0163.includes(k))]
  for (const kolom of tingkat) {
    const { data, error } = await db.from('students').select(kolom.join(', ')).eq('id', studentId).maybeSingle()
    if (!error) return { siswa: data ?? null, kolomAda: data ? Object.keys(data) : [] }
  }
  return { siswa: null, kolomAda: [] }
}

// Status yang tidak digerbang lengkapi data master (sudah bukan siswa berjalan).
const STATUS_TANPA_GERBANG_MASTER = ['Lulus', 'Pindah', 'Nonaktif']

// Penjaga semua endpoint /api/ortu/* (kecuali login/logout). 401 tanpa sesi; 403 GANTI_PASSWORD selama kata sandi awal belum diganti.
// 403 LENGKAPI_DATA: Calon Siswa yang data SPMB-nya belum lengkap (mis. hasil impor TU) wajib melengkapinya dulu
// (endpoint ber-opsi bolehLengkapi saja). 403 DAFTAR_ULANG: Siswa SPMB (Calon Siswa) yang administrasi Tahap 1-nya belum lunas hanya boleh membuka endpoint
// ber-opsi bolehDaftarUlang (administrasi, profil, ganti kata sandi, sesi). Dihitung tiap permintaan, jadi terbuka begitu lunas.
// 403 LENGKAPI_DATA_MASTER: siswa berjalan (bukan Calon Siswa, atau Calon Siswa yang sudah
// di-assign ke kelas/rombel tahun ajaran baru) yang data masternya belum lengkap wajib
// melengkapinya dulu, blocking total (endpoint ber-opsi bolehLengkapiMaster saja: sesi,
// ganti kata sandi, master-data). Calon Siswa tanpa kelas TIDAK digerbang master:
// data singkat SPMB cukup, ortu langsung ke tagihan selama form+dokumen SPMB lengkap.
export async function wajibSesiOrtu(event: H3Event, opsi: { bolehWajibGanti?: boolean, bolehDaftarUlang?: boolean, bolehLengkapi?: boolean, bolehLengkapiMaster?: boolean } = {}): Promise<{ db: any, sesi: SesiOrtu }> {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const token = getCookie(event, COOKIE_ORTU)
  const tolak = () => createError({ statusCode: 401, statusMessage: 'Sesi berakhir. Silakan masuk lagi.' })
  if (!token || token.length > 100) throw tolak()
  const db = klienOrtu(event)
  const tokenHash = hashToken(token)
  const { data: s } = await db.from('parent_sessions').select('student_id, expires_at').eq('token_hash', tokenHash).maybeSingle()
  if (!s || new Date(s.expires_at).getTime() <= Date.now()) {
    deleteCookie(event, COOKIE_ORTU, { path: '/' })
    throw tolak()
  }
  const [{ data: akun }, { siswa, kolomAda }] = await Promise.all([
    db.from('parent_accounts').select('must_change_password').eq('student_id', s.student_id).maybeSingle(),
    muatBarisMaster(db, s.student_id)
  ])
  const domain = jenjangDomainOrtu(event)
  if (!akun || !siswa?.active || (domain && domain !== siswa.grade)) {
    await db.from('parent_sessions').delete().eq('token_hash', tokenHash)
    deleteCookie(event, COOKIE_ORTU, { path: '/' })
    throw tolak()
  }
  const sesi: SesiOrtu = { studentId: siswa.id, nis: siswa.nis || '', nama: siswa.name, grade: siswa.grade, tokenHash, wajibGanti: !!akun.must_change_password, wajibLengkapi: false, wajibLengkapiMaster: false, kekuranganMaster: [] }
  if (sesi.wajibGanti && !opsi.bolehWajibGanti) {
    throw createError({ statusCode: 403, statusMessage: 'Ganti kata sandi awal terlebih dahulu.', data: { kode: 'GANTI_PASSWORD' } })
  }
  if (siswa.student_status === 'Calon Siswa') {
    const { data: reg } = await db.from('spmb_registrations').select(KOLOM_LENGKAP).eq('student_id', siswa.id).is('deleted_at', null).limit(1).maybeSingle()
    sesi.wajibLengkapi = !!reg && kekuranganSpmb(reg).length > 0
    if (sesi.wajibLengkapi && !opsi.bolehLengkapi) {
      throw createError({ statusCode: 403, statusMessage: 'Lengkapi data pendaftaran terlebih dahulu.', data: { kode: 'LENGKAPI_DATA' } })
    }
  }
  const calon = siswa.student_status === 'Calon Siswa'
  const digerbangMaster = !STATUS_TANPA_GERBANG_MASTER.includes(siswa.student_status || 'Aktif') && (!calon || !!siswa.class_id)
  if (digerbangMaster) {
    let kurang = kekuranganMaster(siswa, { kolomAda })
    if (siswa.living_type && !tinggalDenganOrtu(siswa.living_type)) {
      const { data: wali } = await db.from('student_parents').select('name, nik, phone')
        .eq('student_id', siswa.id).eq('relationship', 'wali').maybeSingle()
      kurang = kekuranganMaster(siswa, { kolomAda, wali: wali ?? (siswa.guardian_name ? {} : null) })
    }
    sesi.kekuranganMaster = kurang
    sesi.wajibLengkapiMaster = kurang.length > 0
    if (sesi.wajibLengkapiMaster && !opsi.bolehLengkapiMaster) {
      throw createError({ statusCode: 403, statusMessage: 'Lengkapi data siswa terlebih dahulu.', data: { kode: 'LENGKAPI_DATA_MASTER', kurang } })
    }
  }
  if (siswa.student_status === 'Calon Siswa' && !opsi.bolehDaftarUlang) {
    // Gerbang tahap awal: terbuka setelah pembayaran tahap awal lunas
    // (paket spmb1 Rp2.287.000 / nominal setingan), bukan menunggu seluruh
    // tagihan Tingkat 1 paket lain lunas.
    const { kode, tingkat } = await muatTagihanOrtu(db, sesi.grade, sesi.nis, false)
    const { data: barisSetingan } = await db.from('spmb_settings').select('value').eq('key', KUNCI_SETINGAN_TAHAP_AWAL).maybeSingle()
    const setingan = normalisasiSetinganTahapAwal(barisSetingan?.value)
    const nominal = nominalTahapAwal(setingan, sesi.grade, null, { kode: kode || null, totalTingkat1: tingkat[0]?.total || 0 })
    if (statusLunasTahapAwal(nominal, tingkat[0]?.bayar || 0) !== 'Lunas') {
      throw createError({ statusCode: 403, statusMessage: 'Menu ini terbuka setelah Pembayaran Tahap Awal lunas. Silakan lihat tagihan dan cara pembayarannya di menu Administrasi.', data: { kode: 'DAFTAR_ULANG' } })
    }
  }
  return { db, sesi }
}

// Log aktivitas orang tua. Jangan pernah memasukkan token, kata sandi, atau NIK ke `detail`.
export const catatLogOrtu = (db: any, sesi: Pick<SesiOrtu, 'nis' | 'nama' | 'grade'>, aksi: string, detail = '') =>
  catatLogServer(db, { id: null, nama: `Orang tua ${sesi.nama} (NIS ${sesi.nis}, ${sesi.grade})` }, 'Portal Orang Tua', aksi, detail)
