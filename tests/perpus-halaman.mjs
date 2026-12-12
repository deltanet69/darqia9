// Uji render gambar halaman Perpustakaan Digital (Mode Flip/Scroll) — jalankan: node --experimental-strip-types tests/perpus-halaman.mjs
// Memakai jalur yang sama dengan server/utils/perpusHalaman.ts: pdf.js + @napi-rs/canvas + sharp -> WebP.
import assert from 'node:assert/strict'
import { createCanvas } from '@napi-rs/canvas'
import sharp from 'sharp'
import { pdfContoh } from '../server/utils/perpusContoh.ts'

const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
const doc = await pdfjs.getDocument({
  data: new Uint8Array(pdfContoh({ judul: 'Uji' })), verbosity: 0,
  standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/', cMapUrl: 'node_modules/pdfjs-dist/cmaps/', cMapPacked: true
}).promise
assert.ok(doc.numPages >= 2, 'PDF contoh punya halaman')

for (const w of [240, 800]) {
  const page = await doc.getPage(2)
  const dasar = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: w / dasar.width })
  const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height))
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport, canvas }).promise
  const buf = await sharp(canvas.toBuffer('image/png')).webp({ quality: 83 }).toBuffer()
  assert.equal(buf.subarray(0, 4).toString(), 'RIFF', 'hasil WebP (RIFF)')
  assert.equal(buf.subarray(8, 12).toString(), 'WEBP', 'hasil WebP (WEBP)')
  const meta = await sharp(buf).metadata()
  assert.equal(meta.width, w, `lebar gambar ${w}`)
  const stats = await sharp(buf).stats()
  assert.ok(stats.channels[0].stdev > 1, 'gambar berisi coretan teks, bukan halaman kosong (stdev ' + stats.channels[0].stdev + ')')
  console.log(`ok - render halaman w=${w}: ${meta.width}x${meta.height}, ${buf.length} byte WebP`)
}
await doc.destroy()
console.log('ok - perpus-halaman')
