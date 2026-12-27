// Util bersama alur SPMB (migrasi 0110): gelombang & jendela tes,
// template WA yang dikelola admin, antrean WA, dan rekomendasi kelulusan.
// Dipakai endpoint admin (server/api/admin/spmb/flow/*) dan endpoint
// publik tes/hasil (server/api/spmb/tes*, hasil*).
import { nomorWa62 } from './spmbWaTemplate.ts'
import { fungsiWaDariLabel, rekomendasiKelulusan, soalPerMapel } from '../../app/utils/spmbFlowCore.ts'

export type JenjangKey = 'SMP' | 'SMK'

export const jenjangKeyDariJenjang = (jenjang: string): JenjangKey =>
  (jenjang || '').toUpperCase().startsWith('SMK') ? 'SMK' : 'SMP'

export const DOMAIN_SPMB: Record<JenjangKey, string> = {
  SMP: 'spmb.smpitbca.sch.id',
  SMK: 'spmb.smkitattaqwa9.sch.id'
}

// Nama lengkap sekolah untuk tag {jenjang} di template WA (data jenjang di DB tetap SMP/SMK).
export const NAMA_SEKOLAH: Record<JenjangKey, string> = {
  SMP: 'SMP IT. BINA CENDEKIA ASSALAM (BCA)',
  SMK: 'SMK IT. ATTAQWA 9'
}

export interface BarisRegFlow {
  id: string
  jenjang: string
  jurusan?: string | null
  s_nama: string
  s_nisn?: string | null
  o_nama: string
  o_hp: string
  status: string
  gelombang?: number | null
  keputusan_tes?: string | null
}

export interface BarisGelombang {
  gelombang: number
  label: string
  tes_at: string | null
  durasi_menit: number
  kkm: number
  wawancara_tgl: string | null
  set_smp_id: string | null
  set_smk_id: string | null
  ruang_tes?: string | null
  acak_soal?: boolean
  jumlah_soal?: number
  publikasi: boolean
}

export const linkTes = (r: BarisRegFlow) =>
  `https://${DOMAIN_SPMB[jenjangKeyDariJenjang(r.jenjang)]}/tes/${encodeURIComponent(r.id)}`

// Kartu tes diunduh dari halaman hasil (verifikasi NISN), jadi tautannya sama dengan link hasil.
// Halaman hasil yang sama, tapi langsung menggulir ke kartu tes (?lihat=kartu).
export const linkKartu = (r: BarisRegFlow) => `${linkHasil(r)}?lihat=kartu`

export const linkHasil = (r: BarisRegFlow) =>
  `https://${DOMAIN_SPMB[jenjangKeyDariJenjang(r.jenjang)]}/hasil/${encodeURIComponent(r.id)}`

const fmtTglWib = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
})
const fmtJamWib = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false
})

/** 'Jumat, 12 Desember 2026 pukul 08.00 WIB' */
export function fmtJadwalTes(tesAt: string | null): string {
  if (!tesAt) return '(jadwal belum diatur panitia)'
  const d = new Date(tesAt)
  if (Number.isNaN(d.getTime())) return '(jadwal belum diatur panitia)'
  return `${fmtTglWib.format(d)} pukul ${fmtJamWib.format(d).replace(':', '.')} WIB`
}

/** Jendela akses link tes: dibuka 10 menit sebelum mulai, ditutup mulai + durasi. */
export function jendelaTes(g: BarisGelombang): { buka: Date, mulai: Date, tutup: Date } | null {
  if (!g.tes_at) return null
  const mulai = new Date(g.tes_at)
  if (Number.isNaN(mulai.getTime())) return null
  return {
    buka: new Date(mulai.getTime() - 10 * 60_000),
    mulai,
    tutup: new Date(mulai.getTime() + (g.durasi_menit || 60) * 60_000)
  }
}

/** Bank Soal SPMB: semua soal sejenjang, dipakai semua gelombang. Urut id agar acak per siswa stabil. */
export async function bankSoalJenjang(admin: any, key: JenjangKey): Promise<Array<{ id: string, pertanyaan: string, opsi: string[], kunci: number, mapel?: string | null }>> {
  const { data: sets } = await admin.from('spmb_set_soal').select('id').eq('jenjang', key)
  const ids = (sets || []).map((s: { id: string }) => s.id)
  if (!ids.length) return []
  let { data, error } = await admin.from('spmb_soal').select('id, pertanyaan, opsi, kunci, mapel').in('set_id', ids)
  // Kolom `mapel` (migrasi 0135) belum ada: tes tetap jalan tanpa section mapel.
  if (error) ({ data } = await admin.from('spmb_soal').select('id, pertanyaan, opsi, kunci').in('set_id', ids))
  return ((data || []) as any[]).sort((a, b) => (a.id < b.id ? -1 : 1))
}

/**
 * Soal yang dikerjakan satu calon siswa: `jumlah_soal` dari bank, dibagi rata per mapel (lihat soalPerMapel).
 * Acak nyala: tiap pendaftar (urut id dalam gelombangnya) mengambil jendela berbeda (geser 7 soal) di tiap mapel.
 * Acak mati: semua mendapat soal pertama tiap mapel, urutan sama.
 * shortcut: peringkat dihitung dari id pendaftar yang lebih kecil, id baru yang menyisip di tengah menggeser peringkat; ganti ke kolom nomor_soal bila perlu.
 */
export async function soalSiswa(admin: any, reg: { id: string, jenjang: string, gelombang?: number | null }, gel: BarisGelombang, bank: Awaited<ReturnType<typeof bankSoalJenjang>>) {
  const n = gel.jumlah_soal || 40
  if (gel.acak_soal === false) return soalPerMapel(bank, n, null)
  const key = jenjangKeyDariJenjang(reg.jenjang)
  const { count } = await admin.from('spmb_registrations').select('id', { count: 'exact', head: true })
    .ilike('jenjang', `${key}%`).eq('gelombang', reg.gelombang || 1).lt('id', reg.id)
  return soalPerMapel(bank, n, { benih: `${key}|bank-spmb`, geser: (count || 0) * 7 })
}

/** Satu bank per jenjang: pakai set pertama jenjang itu, buat otomatis bila belum ada. */
export async function setBankJenjang(admin: any, key: JenjangKey): Promise<string> {
  const { data } = await admin.from('spmb_set_soal').select('id').eq('jenjang', key).order('created_at').limit(1)
  if (data?.[0]) return data[0].id
  const { data: baru, error } = await admin.from('spmb_set_soal').insert({ nama: `Bank Soal SPMB ${key}`, jenjang: key }).select('id').single()
  if (error) throw createError({ statusCode: 502, statusMessage: 'Bank soal gagal dibuat.' })
  return baru.id
}

const UUID = /^[0-9a-f-]{36}$/i
const SESI_TTL_DETIK = 45 // klien mengirim detak tiap ~15 detik; lewat TTL sesi dianggap mati

/**
 * Satu sesi tes aktif per pendaftar. Tanpa `sesiLama` = login baru (ditolak bila sesi lain
 * masih berdetak); dengan `sesiLama` = lanjut/detak sesi sendiri. Satu UPDATE bersyarat (atomik).
 * Mengembalikan id sesi, atau null bila sedang dipakai sesi lain.
 */
export async function klaimSesi(admin: any, regId: string, sesiLama: string | null): Promise<string | null> {
  if (sesiLama && !UUID.test(sesiLama)) sesiLama = null
  const baru = sesiLama || crypto.randomUUID()
  const batas = new Date(Date.now() - SESI_TTL_DETIK * 1000).toISOString()
  const syarat = ['sesi_tes.is.null', `sesi_hb.lt."${batas}"`, ...(sesiLama ? [`sesi_tes.eq.${sesiLama}`] : [])].join(',')
  const { data } = await admin.from('spmb_registrations')
    .update({ sesi_tes: baru, sesi_hb: new Date().toISOString() }).eq('id', regId).or(syarat).select('id')
  return data?.length ? baru : null
}

export const GALAT_SESI_AKTIF = 'Sedang ada sesi login aktif untuk nomor pendaftaran ini (mungkin di perangkat lain). Jika ini ananda, tutup sesi sebelumnya lalu coba lagi sekitar 1 menit kemudian.'

/** Token akses tes (tercetak di kartu tes) dicocokkan tanpa membedakan huruf besar/kecil. */
export const tokenCocok = (diberi: unknown, asli: unknown) =>
  typeof diberi === 'string' && typeof asli === 'string' && asli !== '' && diberi.trim().toUpperCase() === asli.toUpperCase()

/** Isi tag {…} pada template WA dari data pendaftaran + gelombang. */
export function renderTemplateFlow(
  isi: string,
  r: BarisRegFlow,
  g: BarisGelombang | null,
  ekstra?: { skor?: number | null, variabel?: Record<string, string> }
): string {
  const peta: Record<string, string> = {
    '{nama_wali}': r.o_nama || '',
    '{nama_anak}': r.s_nama || '',
    '{no_pendaftaran}': r.id,
    '{link_tes}': linkTes(r),
    '{link_hasil}': linkHasil(r),
    '{link_kartu}': linkKartu(r),
    '{jadwal_tes}': g ? fmtJadwalTes(g.tes_at) : '(jadwal belum diatur panitia)',
    '{jenjang}': NAMA_SEKOLAH[jenjangKeyDariJenjang(r.jenjang)],
    '{jurusan}': r.jurusan || '',
    '{skor_tes}': ekstra?.skor != null ? String(ekstra.skor) : '',
    // Variabel Pembayaran Tahap Awal ({nominal_tahap_awal} dkk.) diisi pemanggil
    // dari setingan + konteks keuangan calon; kosong bila tidak diberikan.
    '{nominal_tahap_awal}': ekstra?.variabel?.['{nominal_tahap_awal}'] || '',
    '{batas_bayar}': ekstra?.variabel?.['{batas_bayar}'] || '',
    '{cara_bayar}': ekstra?.variabel?.['{cara_bayar}'] || '',
    '{tanggal_bayar}': ekstra?.variabel?.['{tanggal_bayar}'] || ''
  }
  return Object.entries(peta).reduce((teks, [tag, nilai]) => teks.split(tag).join(nilai), isi || '')
}

/** Rekomendasi sistem: sama dengan rekomendasiKelulusan di app/utils/spmbFlowCore.ts. */
export const rekomendasiFlow = rekomendasiKelulusan

export interface RiwayatWa {
  total: number
  terakhirLabel: string
  terakhirWaktu: string | null
  pengingat: number
  hasilTerkirim: boolean
  perJenis: Record<string, number>
}

/** Ringkas riwayat WA per pendaftar dari baris wa_outbox (urut terbaru dulu); hanya yang terkirim dihitung. */
export function ringkasRiwayatWa(rows: Array<{ reg_id: string, status: string | null, keadaan: string, terkirim_at: string | null, dibuat_at: string }>): Record<string, RiwayatWa> {
  const hasil: Record<string, RiwayatWa> = {}
  for (const o of rows) {
    if (o.keadaan !== 'terkirim') continue
    const label = o.status || ''
    const cur = (hasil[o.reg_id] ||= { total: 0, terakhirLabel: label, terakhirWaktu: o.terkirim_at || o.dibuat_at, pengingat: 0, hasilTerkirim: false, perJenis: {} })
    cur.total++
    cur.perJenis[label] = (cur.perJenis[label] || 0) + 1
    if (label.toLowerCase().startsWith('pengingat')) cur.pengingat++
    if (label.toLowerCase().startsWith('hasil')) cur.hasilTerkirim = true
  }
  return hasil
}

/** NIS berikutnya: SMK 27001xx, SMP 27002xx, lanjut dari NIS terbesar sejenjang berpola 2700xxx. */
export function nisBerikutnyaFlow(ada: Array<{ jenjang: string, nis: string | null }>, key: JenjangKey): string {
  let maks = key === 'SMK' ? 2700100 : 2700200
  for (const x of ada) {
    if (x.jenjang !== key || !/^2700\d{3}$/.test(String(x.nis || ''))) continue
    maks = Math.max(maks, Number(x.nis))
  }
  return String(maks + 1)
}

/** NIS sementara calon siswa SPMB, diturunkan dari ID pendaftaran: 'SPMB27-SMP-AB12CD' -> 'SPMB27AB12CD'. Diganti NIS resmi saat tahun ajaran dimulai. */
export const nisSementaraDariId = (idPendaftaran: string): string => String(idPendaftaran || '').replace(/[^0-9A-Za-z]/g, '')

export interface OpsiAntreWa {
  fungsi?: string
  templateKunci?: string
  sumber?: string
  batchId?: string | null
  dikirimOleh?: string | null
  ulangDari?: number | null
}

const KOLOM_LOG_BARU = ['fungsi', 'template_kunci', 'sumber', 'batch_id', 'dikirim_oleh', 'ulang_dari'] as const

/**
 * Insert satu baris wa_outbox toleran migrasi: coba kolom lengkap dulu,
 * bila kolom log terstruktur (0165) dan/atau lampiran (0130) belum ada
 * (PGRST204), ulangi tanpa kolom yang belum ada. Kode tetap jalan sebelum
 * migrasi dijalankan; metadata menyusul terisi sesudahnya.
 */
export async function insertWaOutbox(admin: any, baris: Record<string, unknown>): Promise<{ error: any }> {
  const tanpaBaru = { ...baris }
  for (const k of KOLOM_LOG_BARU) delete tanpaBaru[k]
  const tanpaLampiran = { ...tanpaBaru }
  delete tanpaLampiran.lampiran
  const metaTanpaLampiran = { ...baris }
  delete metaTanpaLampiran.lampiran
  const percobaan = [baris, metaTanpaLampiran, tanpaBaru, tanpaLampiran]
    .filter((b, i, a) => i === 0 || JSON.stringify(b) !== JSON.stringify(a[i - 1]))
  let hasil: { error: any } = { error: null }
  for (const b of percobaan) {
    hasil = await admin.from('wa_outbox').insert(b)
    if ((hasil.error as { code?: string } | null)?.code !== 'PGRST204') break
  }
  return hasil
}

/**
 * Masukkan satu pesan WA ke antrean wa_outbox (dikirim worker dengan
 * jeda anti-ban). Mengembalikan keadaan: 'antre' | 'sudah_antre' |
 * 'tanpa_nomor' | 'belum_aktif' | 'gagal'.
 * Nomor tidak valid tetap dicatat sebagai baris gagal (dedupe unik per
 * percobaan, supaya kirim ulang sesudah nomor diperbaiki tidak tertahan)
 * agar tidak ada notifikasi yang hilang diam-diam dari log.
 */
export async function antrikanWaFlow(
  admin: any,
  r: BarisRegFlow,
  labelStatus: string,
  isi: string,
  dedupeKey: string,
  lampiran?: string | null,
  opsi?: OpsiAntreWa
): Promise<string> {
  const petakan = fungsiWaDariLabel(labelStatus, opsi?.templateKunci)
  const meta = {
    fungsi: opsi?.fungsi || petakan.fungsi,
    template_kunci: opsi?.templateKunci || petakan.templateKunci,
    sumber: opsi?.sumber || null,
    batch_id: opsi?.batchId || null,
    dikirim_oleh: opsi?.dikirimOleh || null,
    ulang_dari: opsi?.ulangDari ?? null
  }
  const nomor = nomorWa62(r.o_hp || '')
  if (!nomor) {
    const mentah = String(r.o_hp || '').replace(/\D/g, '').slice(0, 20)
    await insertWaOutbox(admin, {
      reg_id: r.id,
      jenjang: r.jenjang,
      status: labelStatus,
      tujuan: mentah || '-',
      isi,
      dedupe_key: `${dedupeKey}:tanpa-nomor:${Date.now()}`.replace(/[^\x21-\x7E]/g, '-').slice(0, 255),
      keadaan: 'gagal',
      galat: `Nomor WA wali tidak valid (${String(r.o_hp || '').trim().slice(0, 20) || 'kosong'}). Perbaiki nomor di data pendaftar lalu kirim ulang.`,
      ...meta
    }).catch(() => null)
    return 'tanpa_nomor'
  }
  const baris: Record<string, unknown> = {
    reg_id: r.id,
    jenjang: r.jenjang,
    status: labelStatus,
    tujuan: nomor,
    isi,
    dedupe_key: dedupeKey.replace(/[^\x21-\x7E]/g, '-').slice(0, 255),
    ...meta,
    ...(lampiran ? { lampiran } : {})
  }
  const { error } = await insertWaOutbox(admin, baris)
  if (!error) return 'antre'
  if ((error as { code?: string }).code === '23505') return 'sudah_antre'
  if ((error as { code?: string }).code === '42P01') return 'belum_aktif'
  return 'gagal'
}

/** Ambil satu baris gelombang (default gelombang 1) atau null. */
export async function ambilGelombang(admin: any, nomor: number): Promise<BarisGelombang | null> {
  const { data } = await admin.from('spmb_gelombang').select('*').eq('gelombang', nomor).maybeSingle()
  return (data as BarisGelombang) || null
}

/** Baris student_parents dari data pendaftaran: blok ayah/ibu/wali (formulir 0109), atau penerima notifikasi untuk data lama. */
export function ortuSiswaDariReg(r: any, studentId: string): Array<Record<string, unknown>> {
  const ortu: Array<Record<string, unknown>> = []
  for (const rel of ['ayah', 'ibu', 'wali'] as const) {
    const blok = r[rel]
    if (blok && typeof blok === 'object' && blok.nama) {
      ortu.push({
        student_id: studentId, relationship: rel, name: String(blok.nama),
        nik: blok.nik || null, phone: blok.wa || null,
        education: blok.pendidikan || null, occupation: blok.pekerjaan || null, income: blok.penghasilan || null
      })
    }
  }
  if (!ortu.length && r.o_nama) {
    const hub = String(r.o_hub || '').toLowerCase()
    const rel = hub.startsWith('ayah') ? 'ayah' : hub.startsWith('ibu') ? 'ibu' : 'wali'
    ortu.push({ student_id: studentId, relationship: rel, name: String(r.o_nama), nik: r.o_nik || null, phone: r.o_hp || null })
  }
  return ortu
}

/* ---------- Lanjutan internal antar jenjang (migrasi 0193) ---------- */

export interface SiswaAsalLanjutan {
  id: string
  nis: string
  grade: string
  name: string
  student_status: string
  birth_date?: string | null
  lewat: 'NISN' | 'NIK'
}

// Status yang dianggap masih bersekolah di jenjang asal. Calon Siswa jenjang
// lain bukan lanjutan (belum pernah jadi siswa aktif di sana).
const STATUS_ASAL_AKTIF = ['Aktif', 'Siswa Aktif', '']

/**
 * Cari siswa jenjang LAIN yang kemungkinan orang yang sama dengan pendaftar:
 * NISN sama persis, cadangan NIK + tanggal lahir sama. Hanya siswa yang masih
 * aktif di jenjang asal. Hasilnya kandidat untuk dikonfirmasi admin — fungsi
 * ini tidak menautkan apa pun.
 */
export async function cariSiswaAsalLanjutan(
  admin: any,
  reg: { jenjang?: string, s_nisn?: string | null, s_nik?: string | null, s_tgl?: string | null }
): Promise<SiswaAsalLanjutan | null> {
  const tujuan = jenjangKeyDariJenjang(String(reg.jenjang || ''))
  const nisn = String(reg.s_nisn || '').replace(/\D/g, '')
  const nik = String(reg.s_nik || '').replace(/\D/g, '')
  const tgl = String(reg.s_tgl || '').slice(0, 10)
  const kolom = 'id, nis, grade, name, student_status, birth_date'
  const layak = (s: any) => s && s.grade !== tujuan && STATUS_ASAL_AKTIF.includes(String(s.student_status || '').trim())
  if (nisn.length === 10) {
    const { data } = await admin.from('students').select(kolom).eq('nisn', nisn).neq('grade', tujuan)
    const s = (data || []).find(layak)
    if (s) return { ...s, lewat: 'NISN' }
  }
  if (nik.length === 16 && /^\d{4}-\d{2}-\d{2}$/.test(tgl)) {
    const { data } = await admin.from('students').select(kolom).eq('nik', nik).neq('grade', tujuan)
    const s = (data || []).find((x: any) => layak(x) && String(x.birth_date || '').slice(0, 10) === tgl)
    if (s) return { ...s, lewat: 'NIK' }
  }
  return null
}

/** Kolom lanjutan (0193) mungkin belum ada: probe sekali per request. */
export async function kolomLanjutanAda(admin: any): Promise<{ siswaAsal: boolean, regLanjutan: boolean }> {
  const [a, b] = await Promise.all([
    admin.from('students').select('siswa_asal_id').limit(1),
    admin.from('spmb_registrations').select('lanjutan_status').limit(1)
  ])
  return { siswaAsal: !a.error, regLanjutan: !b.error }
}
