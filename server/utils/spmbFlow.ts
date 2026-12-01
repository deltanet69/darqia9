// Util bersama alur SPMB (migrasi 0110): gelombang & jendela tes,
// template WA yang dikelola admin, antrean WA, dan rekomendasi kelulusan.
// Dipakai endpoint admin (server/api/admin/spmb/flow/*) dan endpoint
// publik tes/hasil (server/api/spmb/tes*, hasil*).
import { nomorWa62 } from './spmbWaTemplate.ts'

export type JenjangKey = 'SMP' | 'SMK'

export const jenjangKeyDariJenjang = (jenjang: string): JenjangKey =>
  (jenjang || '').toUpperCase().startsWith('SMK') ? 'SMK' : 'SMP'

export const DOMAIN_SPMB: Record<JenjangKey, string> = {
  SMP: 'spmb.smpitbca.sch.id',
  SMK: 'spmb.smkitattaqwa9.sch.id'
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

export function setIdUntuk(g: BarisGelombang, key: JenjangKey): string | null {
  return key === 'SMK' ? g.set_smk_id : g.set_smp_id
}

/** Isi tag {…} pada template WA dari data pendaftaran + gelombang. */
export function renderTemplateFlow(
  isi: string,
  r: BarisRegFlow,
  g: BarisGelombang | null,
  ekstra?: { skor?: number | null }
): string {
  const peta: Record<string, string> = {
    '{nama_wali}': r.o_nama || '',
    '{nama_anak}': r.s_nama || '',
    '{no_pendaftaran}': r.id,
    '{link_tes}': linkTes(r),
    '{link_hasil}': linkHasil(r),
    '{link_kartu}': linkKartu(r),
    '{jadwal_tes}': g ? fmtJadwalTes(g.tes_at) : '(jadwal belum diatur panitia)',
    '{jenjang}': jenjangKeyDariJenjang(r.jenjang),
    '{jurusan}': r.jurusan || '',
    '{skor_tes}': ekstra?.skor != null ? String(ekstra.skor) : ''
  }
  return Object.entries(peta).reduce((teks, [tag, nilai]) => teks.split(tag).join(nilai), isi || '')
}

/** Rekomendasi sistem: Lulus bila skor tes >= KKM dan skor wawancara >= 60. */
export function rekomendasiFlow(
  tes: { skor: number } | null,
  wawancara: { status: string, skor: number | null } | null,
  kkm: number
): 'Lulus' | 'Tidak Lulus' | 'Belum Lengkap' {
  if (!tes || !wawancara || wawancara.status !== 'Selesai' || wawancara.skor == null) return 'Belum Lengkap'
  return tes.skor >= kkm && wawancara.skor >= 60 ? 'Lulus' : 'Tidak Lulus'
}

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

/**
 * Masukkan satu pesan WA ke antrean wa_outbox (dikirim worker dengan
 * jeda anti-ban). Mengembalikan keadaan: 'antre' | 'sudah_antre' |
 * 'tanpa_nomor' | 'belum_aktif' | 'gagal'.
 */
export async function antrikanWaFlow(
  admin: any,
  r: BarisRegFlow,
  labelStatus: string,
  isi: string,
  dedupeKey: string
): Promise<string> {
  const nomor = nomorWa62(r.o_hp || '')
  if (!nomor) return 'tanpa_nomor'
  const { error } = await admin.from('wa_outbox').insert({
    reg_id: r.id,
    jenjang: r.jenjang,
    status: labelStatus,
    tujuan: nomor,
    isi,
    dedupe_key: dedupeKey.replace(/[^\x21-\x7E]/g, '-').slice(0, 255)
  })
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
