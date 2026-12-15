// Detail Jawaban penilaian: satu daftar semua soal satu penugasan (PG, Isian,
// Interaktif, Esai) dari RPC cbt_jawaban_penugasan (migrasi 0168).
// Format jawaban siswa dari aplikasi: PG tunggal = "indeks opsi", PG multi =
// [indeks, ...], Isian/Esai = teks. Kunci: huruf opsi, [huruf, ...] untuk multi,
// atau teks (beberapa jawaban benar isian dipisah titik koma).

export interface JawabanPenugasan {
  questionId: string
  nomor: number
  tipe: 'PG' | 'Isian' | 'Esai' | 'Interaktif'
  pertanyaan: string
  imageUrl: string | null
  mediaType: 'audio' | 'video' | null
  mediaUrl: string | null
  storyText: string | null
  isRtl: boolean
  isMultiSelect: boolean
  interactiveAnswerType: 'PG' | 'PG_Multi' | 'Isian' | null
  options: { key: string, text: string }[] | null
  kunci: unknown
  rubrik: string | null
  rubricImageUrl: string | null
  jawabanPasti: string | null
  jawaban: unknown
  skor: number | null
  bobot: number
}

export type StatusJawaban = 'benar' | 'salah' | 'kosong' | 'esai'
export type FilterJawaban = 'semua' | 'PG' | 'Esai' | 'salah' | 'kosong'

const teks = (v: unknown): string => typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v)

// Mode penilaian objektif, sama dengan cbt_nilai_jawaban di database.
export const modeObjektif = (j: Pick<JawabanPenugasan, 'tipe' | 'isMultiSelect' | 'interactiveAnswerType'>): 'single' | 'multi' | 'isian' | 'esai' => {
  if (j.tipe === 'PG') return j.isMultiSelect ? 'multi' : 'single'
  if (j.tipe === 'Interaktif') {
    if (j.interactiveAnswerType === 'PG_Multi') return 'multi'
    if (j.interactiveAnswerType === 'Isian') return 'isian'
    return 'single'
  }
  if (j.tipe === 'Isian') return 'isian'
  return 'esai'
}

export const jawabanKosong = (jawaban: unknown): boolean => {
  if (jawaban === null || jawaban === undefined) return true
  if (Array.isArray(jawaban)) return jawaban.length === 0
  return teks(jawaban).trim() === ''
}

// Huruf opsi yang dipilih siswa (PG tunggal/multi). Indeks di luar opsi diabaikan.
export const hurufDipilih = (j: JawabanPenugasan): string[] => {
  const opsi = j.options ?? []
  const indeks = Array.isArray(j.jawaban) ? j.jawaban : [j.jawaban]
  const huruf: string[] = []
  for (const i of indeks) {
    const n = Number(teks(i))
    const o = Number.isInteger(n) ? opsi[n] : undefined
    if (o && !huruf.includes(o.key.toUpperCase())) huruf.push(o.key.toUpperCase())
  }
  return huruf
}

export const hurufKunci = (j: JawabanPenugasan): string[] => {
  const kunci = Array.isArray(j.kunci) ? j.kunci : [j.kunci]
  return [...new Set(kunci.map(k => teks(k).trim().toUpperCase()).filter(Boolean))]
}

const normIsian = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ')

// Benar/salah/kosong soal objektif; esai berstatus 'esai' (dinilai guru/AI, bukan benar-salah).
export const statusJawaban = (j: JawabanPenugasan): StatusJawaban => {
  const mode = modeObjektif(j)
  if (mode === 'esai') return 'esai'
  if (jawabanKosong(j.jawaban)) return 'kosong'
  if (mode === 'isian') {
    const jawab = normIsian(teks(j.jawaban))
    const cocok = teks(j.kunci).split(';').some(k => normIsian(k) !== '' && normIsian(k) === jawab)
    return cocok ? 'benar' : 'salah'
  }
  const dipilih = [...hurufDipilih(j)].sort()
  const kunci = [...hurufKunci(j)].sort()
  return dipilih.length > 0 && dipilih.join(',') === kunci.join(',') ? 'benar' : 'salah'
}

const teksOpsi = (j: JawabanPenugasan, huruf: string): string => {
  const o = (j.options ?? []).find(x => x.key.toUpperCase() === huruf.toUpperCase())
  return o ? `${o.key}. ${o.text}` : huruf
}

// Tampilan jawaban siswa untuk baris daftar: "B. teks opsi" / "A, C" / teks isian.
export const labelJawaban = (j: JawabanPenugasan): string => {
  if (jawabanKosong(j.jawaban)) return 'Tidak dijawab'
  if (modeObjektif(j) === 'isian' || modeObjektif(j) === 'esai') return teks(j.jawaban)
  const huruf = hurufDipilih(j)
  return huruf.length ? huruf.map(h => teksOpsi(j, h)).join(' · ') : teks(j.jawaban)
}

export const labelKunci = (j: JawabanPenugasan): string => {
  if (modeObjektif(j) === 'isian') return teks(j.kunci).split(';').map(k => k.trim()).filter(Boolean).join(' / ') || '-'
  const huruf = hurufKunci(j)
  return huruf.length ? huruf.map(h => teksOpsi(j, h)).join(' · ') : '-'
}

export const ringkasJawaban = (daftar: JawabanPenugasan[]) => {
  const objektif = daftar.filter(j => modeObjektif(j) !== 'esai')
  return {
    benar: objektif.filter(j => statusJawaban(j) === 'benar').length,
    salah: objektif.filter(j => statusJawaban(j) === 'salah').length,
    kosong: objektif.filter(j => statusJawaban(j) === 'kosong').length,
    totalObjektif: objektif.length,
    esai: daftar.filter(j => j.tipe === 'Esai').length,
    esaiMenunggu: daftar.filter(j => j.tipe === 'Esai' && j.skor === null).length
  }
}

export const saringJawaban = (daftar: JawabanPenugasan[], filter: FilterJawaban, cariNomor: string): JawabanPenugasan[] => {
  const q = cariNomor.trim()
  return daftar.filter((j) => {
    if (q && String(j.nomor) !== q) return false
    if (filter === 'semua') return true
    if (filter === 'PG') return j.tipe === 'PG' || j.tipe === 'Isian' || j.tipe === 'Interaktif'
    if (filter === 'Esai') return j.tipe === 'Esai'
    return statusJawaban(j) === filter
  })
}

// Tanda jawaban esai yang perlu dicek guru (dugaan hasil AI/copas dari luar). Bukan vonis:
// hanya bukti keras di teks jawaban (link, gambar, menyebut AI, format markdown khas AI).
export const tandaCurigaAI = (jawaban?: string | null): string[] => {
  const t = String(jawaban ?? '')
  if (!t.trim()) return []
  const tanda: string[] = []
  if (/https?:\/\/|www\./i.test(t)) tanda.push('ada link')
  if (/!\[[^\]]*\]\(|<img/i.test(t)) tanda.push('ada gambar')
  if (/chatgpt|gemini|openai|sebagai ai|as an ai|model bahasa/i.test(t)) tanda.push('menyebut AI')
  const barisDaftar = t.split(/\n/).filter(b => /^\s*[-•]\s+\S/.test(b)).length
  if (/\*\*[^*]+\*\*/.test(t) || /^\s*#{1,3}\s+\S/m.test(t) || barisDaftar >= 3) tanda.push('format markdown khas AI')
  if (/^\s*sumber\s*:/im.test(t)) tanda.push('ada baris sumber')
  return tanda
}
