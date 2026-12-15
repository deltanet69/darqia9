// Logika murni Hentikan Paksa CBT (tanpa Vue/Supabase, agar bisa diuji).
// Keputusan user 15 Des 2026: hanya Superadmin, wajib kategori alasan + catatan,
// jawaban terakhir terkumpul dinilai apa adanya (tidak 0), bisa dipulihkan,
// susulan tetap bisa atas keputusan Superadmin & panitia ujian.

export const KATEGORI_HENTI = [
  { kunci: 'mencontek', label: 'Mencontek (contekan / HP kedua)' },
  { kunci: 'kerja_sama', label: 'Kerja sama dengan siswa lain' },
  { kunci: 'tetap_nyontek', label: 'Tetap nyontek setelah ditegur' },
  { kunci: 'lainnya', label: 'Lainnya (jelaskan di catatan)' }
] as const

export type KategoriHenti = typeof KATEGORI_HENTI[number]['kunci']

export const labelKategoriHenti = (kategori: string | null | undefined): string =>
  KATEGORI_HENTI.find(k => k.kunci === kategori)?.label ?? 'Pelanggaran tata tertib ujian'

export const kategoriHentiValid = (kategori: string): kategori is KategoriHenti =>
  KATEGORI_HENTI.some(k => k.kunci === kategori)

// Modal henti/pulihkan hanya boleh dikonfirmasi bila alasan lengkap:
// henti = kategori dipilih + catatan >= 3 karakter; pulihkan = catatan saja.
export function validasiHentiPaksa(kategori: string, catatan: string): string {
  if (!kategoriHentiValid(kategori)) return 'Pilih kategori alasan penghentian terlebih dahulu.'
  if (catatan.trim().length < 3) return 'Catatan alasan penghentian wajib diisi.'
  return ''
}

export function validasiPulihkanHenti(catatan: string): string {
  if (catatan.trim().length < 3) return 'Catatan alasan pemulihan wajib diisi.'
  return ''
}

export const LABEL_DIHENTIKAN_PAKSA = 'Dihentikan Paksa — Kecurangan'

// Jendela ujian asli sudah lewat? Dipakai modal Pulihkan untuk memperingatkan
// bahwa jalur lanjutannya susulan, bukan melanjutkan sesi yang sama.
export function jendelaUjianLewat(
  mulaiUjianIso: string | null | undefined,
  durasiMenit: number | null | undefined,
  sekarangMs: number
): boolean {
  if (!mulaiUjianIso || !durasiMenit) return false
  const mulai = new Date(mulaiUjianIso).getTime()
  if (!Number.isFinite(mulai)) return false
  return sekarangMs >= mulai + durasiMenit * 60_000
}
