// GET /api/perpus/halaman/:id?i=0&w=800 — gambar satu halaman buku (WebP) untuk Mode Flip/Scroll.
// Aturan akses sama dengan /api/perpus/teks/:id. Berkas PDF tidak pernah dikirim ke klien.
import { akhirPekanWib, formatBerkas, terbukaUntuk } from '../../../../app/composables/perpusCore'
import { barisKatalog, wajibSiswa } from '../../../utils/perpus'
import { gambarHalaman } from '../../../utils/perpusHalaman'

export default defineEventHandler(async (event) => {
  const { db, siswa } = await wajibSiswa(event)
  const b = (await barisKatalog(db)).find(x => x.id === getRouterParam(event, 'id'))
  if (!b || !terbukaUntuk(b, siswa)) throw createError({ statusCode: 404, statusMessage: 'Buku tidak ditemukan.' })
  if (b.akhir_pekan && !akhirPekanWib()) throw createError({ statusCode: 403, statusMessage: 'Buku ini hanya dapat dibuka Sabtu dan Minggu.' })
  if (formatBerkas(b.path_pdf) === 'epub') throw createError({ statusCode: 415, statusMessage: 'Format EPUB belum bisa dibaca di sini.' })
  const q = getQuery(event)
  const i = Math.max(0, Math.floor(Number(q.i)) || 0)
  const w = Math.min(1600, Math.max(160, Math.floor(Number(q.w)) || 800))
  const { buf, etag } = await gambarHalaman(b, i, w).catch((e) => {
    if (e?.statusCode) throw e
    throw createError({ statusCode: 422, statusMessage: 'Halaman buku gagal dimuat.' })
  })
  setHeader(event, 'Content-Type', 'image/webp')
  setHeader(event, 'Content-Length', buf.length)
  setHeader(event, 'Cache-Control', 'private, max-age=86400')
  setHeader(event, 'ETag', etag)
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  if (getHeader(event, 'if-none-match') === etag) {
    setResponseStatus(event, 304)
    return null
  }
  return buf
})
