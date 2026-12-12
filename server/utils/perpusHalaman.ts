// Gambar halaman buku untuk Mode Flip/Scroll pembaca siswa: PDF dirender di server menjadi WebP per halaman,
// klien hanya menerima gambar halaman yang sedang dibaca (bukan berkas PDF). Hasil render di-cache di disk
// (PERPUS_DIR/cache-halaman) sehingga halaman populer hanya dirender sekali.
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
// @ts-ignore - @napi-rs/canvas adalah dependensi pdfjs-dist; tipe resminya tidak selalu terbaca di build ini
import { createCanvas } from '@napi-rs/canvas'
import sharp from 'sharp'
import { jalurBerkas } from './perpus'
import { dokumenBuku } from './perpusTeks'

// Lebar gambar dibatasi ke ember tetap agar varian cache tidak meledak.
const EMBER = [240, 480, 800, 1100, 1400]
export const lebarEmber = (w: number) => EMBER.find(x => x >= w) || EMBER[EMBER.length - 1]!

const berjalan = new Map<string, Promise<Buffer>>()

export async function gambarHalaman(b: { id: string, path_pdf: string }, i: number, wMinta: number): Promise<{ buf: Buffer, etag: string }> {
  const w = lebarEmber(wMinta)
  const pathPdf = jalurBerkas(b.path_pdf)
  const info = pathPdf ? await stat(pathPdf).catch(() => null) : null
  const versi = info?.isFile() ? `${Math.floor(info.mtimeMs)}-${info.size}` : 'contoh'
  const etag = `"${b.id}-${versi}-${i}-${w}"`
  const rel = `cache-halaman/${b.id}/${versi}/${i}-${w}.webp`
  const pathCache = jalurBerkas(rel)
  if (pathCache) {
    const ada = await readFile(pathCache).catch(() => null)
    if (ada?.length) return { buf: ada, etag }
  }
  let p = berjalan.get(rel)
  if (!p) {
    p = (async () => {
      const d = await dokumenBuku(b)
      if (i < 0 || i >= d.doc.numPages) throw createError({ statusCode: 404, statusMessage: 'Halaman tidak ditemukan.' })
      const page = await d.doc.getPage(i + 1)
      const dasar = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: w / dasar.width })
      const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvasContext: ctx, viewport, canvas }).promise
      const buf = await sharp(canvas.toBuffer('image/png')).webp({ quality: w <= 480 ? 76 : 83 }).toBuffer()
      if (pathCache) {
        // tulis lewat berkas sementara lalu rename: permintaan bersamaan tidak membaca cache setengah jadi
        await mkdir(dirname(pathCache), { recursive: true }).catch(() => {})
        const tmp = `${pathCache}.${process.pid}.tmp`
        await writeFile(tmp, buf).then(() => rename(tmp, pathCache)).catch(() => {})
      }
      return buf
    })()
    berjalan.set(rel, p)
    p.catch(() => {}).finally(() => berjalan.delete(rel))
  }
  return { buf: await p, etag }
}
