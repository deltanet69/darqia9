// Kategorisasi eligibilitas susulan per siswa (logika murni, tanpa Vue/Supabase, agar bisa diuji).
// Aturan user: hanya siswa belum selesai yang dicentang operator yang bisa masuk jendela susulan;
// pelanggaran ke-3 (occurrence >= 3, tidak dipulihkan) tidak boleh susulan sama sekali.

export interface SiswaSusulanInput {
  status: string // 'Belum mulai' | 'Mengerjakan' | 'Selesai' | 'Terkunci' | ...
  progress: number
  total: number
  pelanggaran?: { ke: number, terkunci: boolean }[] // hanya yang tidak dipulihkan
}

export type KategoriSusulan = 'belum-ujian' | 'belum-lengkap' | 'terkunci' | 'dilarang' | 'selesai'

export interface HasilKategoriSusulan {
  kategori: KategoriSusulan
  label: string
  eligible: boolean
}

export function kategoriSusulan(s: SiswaSusulanInput): HasilKategoriSusulan {
  const pelanggaran = s.pelanggaran ?? []
  const keTerbesar = pelanggaran.reduce((n, p) => Math.max(n, p.ke), 0)
  if (keTerbesar >= 3) {
    return { kategori: 'dilarang', label: `Terkunci pelanggaran ke-${keTerbesar} — tidak boleh susulan`, eligible: false }
  }
  if (s.status === 'Selesai') {
    return { kategori: 'selesai', label: 'Sudah selesai', eligible: false }
  }
  const terkunci = pelanggaran.filter(p => p.terkunci).sort((a, b) => b.ke - a.ke)[0]
  if (s.status === 'Terkunci' || terkunci) {
    const ke = terkunci?.ke ?? keTerbesar
    const label = ke > 0 ? `Terkunci pelanggaran ke-${ke}` : 'Terkunci'
    return {
      kategori: 'terkunci',
      label: s.progress > 0 ? `${label} · ${s.progress}/${s.total} terjawab` : label,
      eligible: true
    }
  }
  if (s.status === 'Belum mulai' && s.progress === 0) {
    return { kategori: 'belum-ujian', label: 'Belum ujian sama sekali', eligible: true }
  }
  return {
    kategori: 'belum-lengkap',
    label: `Jawaban belum lengkap · ${s.progress}/${s.total} terjawab`,
    eligible: true
  }
}
