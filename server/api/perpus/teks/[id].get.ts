// GET /api/perpus/teks/:id?dari=0&jml=4[&meta=1] — teks halaman buku (paragraf) untuk pembaca siswa; meta=1 menyertakan daftar isi.
// Aturan akses sama dengan /api/perpus/berkas/:id.
import { akhirPekanWib, formatBerkas, terbukaUntuk } from '../../../../app/composables/perpusCore'
import { barisKatalog, wajibSiswa } from '../../../utils/perpus'
import { teksHalaman } from '../../../utils/perpusTeks'

export default defineEventHandler(async (event) => {
  const { db, siswa } = await wajibSiswa(event)
  const b = (await barisKatalog(db)).find(x => x.id === getRouterParam(event, 'id'))
  if (!b || !terbukaUntuk(b, siswa)) throw createError({ statusCode: 404, statusMessage: 'Buku tidak ditemukan.' })
  if (b.akhir_pekan && !akhirPekanWib()) throw createError({ statusCode: 403, statusMessage: 'Buku ini hanya dapat dibuka Sabtu dan Minggu.' })
  if (formatBerkas(b.path_pdf) === 'epub') throw createError({ statusCode: 415, statusMessage: 'Format EPUB belum bisa dibaca di sini.' })
  const q = getQuery(event)
  const dari = Math.max(0, Math.floor(Number(q.dari)) || 0)
  const jml = Math.min(8, Math.max(1, Math.floor(Number(q.jml)) || 3))
  const r = await teksHalaman(b, dari, jml, q.meta === '1').catch((e) => {
    if (e?.statusCode) throw e
    throw createError({ statusCode: 422, statusMessage: 'Teks buku gagal dibaca.' })
  })
  setHeader(event, 'Cache-Control', 'private, max-age=600')
  return r
})
