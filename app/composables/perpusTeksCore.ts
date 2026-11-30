// Logika murni pembaca teks Perpustakaan Digital: potongan teks halaman PDF (pdf.js) -> paragraf yang enak dibaca.
// Paragraf berawalan "# " = judul. Dipakai server (server/utils/perpusTeks.ts) dan tes.
export interface ItemTeks { s: string, x: number, y: number, h: number }

const AWAL_BUTIR = /^(\d+[.)]|[a-z][.)]|[•·–-])\s/i
const AKHIR_KALIMAT = /[.!?:;”"»)؟۔]$/

export function susunParagraf(items: ItemTeks[], tinggiHal: number): string[] {
  const baris: Array<{ t: string, x: number, y: number, h: number }> = []
  for (const it of items) {
    if (!it.s) continue
    const b = baris.at(-1)
    if (b && Math.abs(it.y - b.y) <= Math.max(it.h, b.h) * 0.4) { b.t += it.s; b.h = Math.max(b.h, it.h) } else baris.push({ t: it.s, x: it.x, y: it.y, h: it.h })
  }
  // nomor halaman / kepala-kaki halaman: baris pendek di pinggir atas-bawah
  const isi = baris
    .map(b => ({ ...b, t: b.t.replace(/\s+/g, ' ').trim() }))
    .filter(b => b.t && !((b.y < tinggiHal * 0.08 || b.y > tinggiHal * 0.93) && b.t.length <= 80))
  if (!isi.length) return []

  const tinggi = isi.map(b => b.h).sort((a, b) => a - b)
  const badan = tinggi[Math.floor(tinggi.length / 2)]!
  const kiri = Math.min(...isi.map(b => b.x))
  const hasil: string[] = []
  let cur = ''
  let prev: (typeof isi)[number] | null = null
  let prevJudul = false
  const tutup = () => { if (cur) hasil.push(cur); cur = '' }

  for (const l of isi) {
    if (l.h > badan * 1.25 && l.t.length < 140) {
      if (prevJudul && Math.abs(prev!.h - l.h) < 0.5) hasil[hasil.length - 1] += ' ' + l.t
      else { tutup(); hasil.push('# ' + l.t) }
      prevJudul = true; prev = l
      continue
    }
    const baru = !cur || prevJudul || prev!.y - l.y > l.h * 1.7
      || (l.x - kiri > l.h * 0.8 && AKHIR_KALIMAT.test(prev!.t)) || AWAL_BUTIR.test(l.t)
    if (baru) { tutup(); cur = l.t } else if (/\p{L}-$/u.test(cur) && /^\p{Ll}/u.test(l.t)) cur = cur.slice(0, -1) + l.t
    else cur += ' ' + l.t
    prevJudul = false; prev = l
  }
  tutup()
  return hasil
}
