// Logika murni Pengujian Bank Soal SPMB oleh Guru (pra-testing sebelum ujian
// calon siswa). Dipakai server (skoring/gerbang) dan UI (label status).
// Hasil pengujian guru TIDAK pernah masuk data calon siswa.

export type ModePengujian = 'persis' | 'semua'
export type StatusPengujian = 'belum' | 'sedang' | 'selesai' | 'kedaluwarsa'

export interface AssignmentPengujian {
  status?: string | null // belum | sedang | selesai (kedaluwarsa diturunkan)
  batas_at?: string | null
  mulai_at?: string | null
  selesai_at?: string | null
  durasi_menit?: number | null
}

/** Status tampil: selesai > sedang (sudah mulai) > kedaluwarsa (lewat batas, belum mulai) > belum. */
export function statusPengujian(a: AssignmentPengujian, sekarang: Date = new Date()): StatusPengujian {
  if (a.status === 'selesai' || a.selesai_at) return 'selesai'
  if (a.status === 'sedang' || a.mulai_at) return 'sedang'
  if (a.batas_at && sekarang.getTime() > new Date(a.batas_at).getTime()) return 'kedaluwarsa'
  return 'belum'
}

/** Mulai baru hanya sebelum batas. Yang sudah berjalan boleh dilanjutkan (durasi mode yang mengatur). */
export function bolehMulaiPengujian(a: AssignmentPengujian, sekarang: Date = new Date()): boolean {
  const s = statusPengujian(a, sekarang)
  return s === 'belum' || s === 'sedang'
}

/** Sisa detik mode persis; null = tanpa batas durasi (mode semua soal). */
export function sisaDetikPengujian(a: AssignmentPengujian, sekarang: Date = new Date()): number | null {
  if (!a.durasi_menit || !a.mulai_at) return null
  const habis = new Date(a.mulai_at).getTime() + a.durasi_menit * 60_000
  return Math.max(0, Math.floor((habis - sekarang.getTime()) / 1000))
}

export interface SoalBank { id: string, mapel?: string | null, pertanyaan: string, opsi: string[], kunci: number }
export interface SoalPublikGuru { id: string, mapel: string, pertanyaan: string, opsi: string[], urut: number[] }

/**
 * Soal yang boleh dikirim ke browser guru SEBELUM mengumpulkan: tanpa kunci,
 * tanpa indikator benar apa pun. `urut` = posisi tampil -> indeks pilihan asli
 * (pola sama dengan tes calon siswa), jawaban disimpan indeks asli.
 */
export function soalPublikGuru(q: SoalBank, urut: number[]): SoalPublikGuru {
  return {
    id: q.id,
    mapel: q.mapel || 'Umum',
    pertanyaan: q.pertanyaan,
    opsi: urut.map(i => q.opsi[i] ?? ''),
    urut: [...urut]
  }
}

/** Skoring di server dari kunci bank. Jawaban di luar daftar soal diabaikan. */
export function hitungSkorPengujian(soal: Array<Pick<SoalBank, 'id' | 'kunci'>>, jawaban: Record<string, unknown>) {
  const total = soal.length
  const benar = soal.filter(q => jawaban[q.id] === q.kunci).length
  return { benar, total, skor: total ? Math.round((benar / total) * 100) : 0 }
}

/** Saring jawaban kiriman: hanya soal attempt ini, nilai indeks 0..3. */
export function saringJawabanPengujian(soalIds: string[], masuk: unknown): Record<string, number> {
  const sah = new Set(soalIds)
  const hasil: Record<string, number> = {}
  if (!masuk || typeof masuk !== 'object' || Array.isArray(masuk)) return hasil
  for (const [id, v] of Object.entries(masuk as Record<string, unknown>)) {
    if (sah.has(id) && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 3) hasil[id] = v
  }
  return hasil
}

/** Saring tanda soal bermasalah: hanya soal attempt ini, tanpa duplikat. */
export function saringTandaPengujian(soalIds: string[], masuk: unknown): string[] {
  const sah = new Set(soalIds)
  if (!Array.isArray(masuk)) return []
  return [...new Set(masuk.filter((x): x is string => typeof x === 'string' && sah.has(x)))]
}

export const LABEL_STATUS_PENGUJIAN: Record<StatusPengujian, string> = {
  belum: 'Belum Mulai',
  sedang: 'Sedang Mengerjakan',
  selesai: 'Selesai',
  kedaluwarsa: 'Kedaluwarsa'
}
