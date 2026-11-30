// Teks buku per halaman untuk pembaca siswa: PDF dibuka di server, hanya halaman yang diminta yang diekstrak.
// Klien menerima teks beberapa KB per permintaan, bukan PDF berpuluh MB.
// shortcut: dokumen terbuka disimpan di memori (maks 6 buku, 10 menit); naikkan batas bila RAM server lega dan buku populer lebih banyak.
import { readFile, stat } from 'node:fs/promises'
import { susunParagraf, type ItemTeks } from '../../app/composables/perpusTeksCore'
import { jalurBerkas } from './perpus'
import { pdfContoh } from './perpusContoh'

interface Isi { judul: string, i: number, tingkat: number }
interface Buka { doc: any, hal: Map<number, Promise<string[]>>, isi?: Promise<Isi[]> }

const MAKS_BUKU = 6
const buka = new Map<string, { exp: number, p: Promise<Buka> }>()

async function dokumen(b: { id: string, path_pdf: string }): Promise<Buka> {
  const path = jalurBerkas(b.path_pdf)
  const info = path ? await stat(path).catch(() => null) : null
  let kunci = `${b.path_pdf}:${info?.mtimeMs}:${info?.size}`
  let ambil: () => Promise<Uint8Array>
  if (info?.isFile()) ambil = async () => new Uint8Array(await readFile(path!))
  else if (import.meta.dev) { kunci = `contoh:${b.id}`; ambil = async () => new Uint8Array(pdfContoh(b)) } // dev lokal: PDF contoh
  else throw createError({ statusCode: 404, statusMessage: 'Berkas buku belum tersedia.' })

  const ada = buka.get(kunci)
  if (ada && ada.exp > Date.now()) { ada.exp = Date.now() + 600_000; return ada.p }
  const p = (async () => {
    const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const doc = await pdfjs.getDocument({ data: await ambil(), isEvalSupported: false, useSystemFonts: false, disableFontFace: true, verbosity: 0 }).promise
    return { doc, hal: new Map() } as Buka
  })()
  p.catch(() => buka.delete(kunci))
  buka.set(kunci, { exp: Date.now() + 600_000, p })
  while (buka.size > MAKS_BUKU) {
    const [k, v] = buka.entries().next().value!
    buka.delete(k)
    v.p.then(x => x.doc.destroy()).catch(() => {})
  }
  return p
}

async function halaman(d: Buka, i: number): Promise<string[]> {
  const page = await d.doc.getPage(i + 1)
  const tc = await page.getTextContent()
  const items: ItemTeks[] = tc.items.filter((x: any) => typeof x.str === 'string').map((x: any) => ({ s: x.str, x: x.transform[4], y: x.transform[5], h: x.height || Math.abs(x.transform[3]) }))
  return susunParagraf(items, page.view[3])
}

async function daftarIsi(d: Buka): Promise<Isi[]> {
  const hasil: Isi[] = []
  const jalan = async (items: any[], tingkat: number) => {
    for (const it of items) {
      if (hasil.length >= 400) return
      try {
        const dest = typeof it.dest === 'string' ? await d.doc.getDestination(it.dest) : it.dest
        const idx = dest ? await d.doc.getPageIndex(dest[0]) : -1
        if (idx >= 0) hasil.push({ judul: String(it.title || '').trim().slice(0, 120) || `Halaman ${idx + 1}`, i: idx, tingkat: Math.min(tingkat, 3) })
      } catch { /* tujuan tak terbaca: lewati */ }
      if (it.items?.length) await jalan(it.items, tingkat + 1)
    }
  }
  try { await jalan((await d.doc.getOutline()) || [], 0) } catch { /* tanpa daftar isi */ }
  return hasil
}

export async function teksHalaman(b: { id: string, path_pdf: string }, dari: number, jml: number, meta: boolean) {
  const d = await dokumen(b)
  const n: number = d.doc.numPages
  const ids = Array.from({ length: Math.max(0, Math.min(jml, n - dari)) }, (_, k) => dari + k)
  const hal = await Promise.all(ids.map((i) => {
    let t = d.hal.get(i)
    if (!t) { t = halaman(d, i); d.hal.set(i, t); t.catch(() => d.hal.delete(i)) }
    return t
  }))
  if (meta && !d.isi) d.isi = daftarIsi(d)
  return { n, dari, hal, isi: meta ? await d.isi : undefined }
}
