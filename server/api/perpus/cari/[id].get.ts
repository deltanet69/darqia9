// GET /api/perpus/cari/:id?q=istilah — cari teks di dalam satu buku, hasil berupa halaman + cuplikan.
// Aturan akses sama dengan /api/perpus/teks/:id.
import { akhirPekanWib, formatBerkas, terbukaUntuk } from '../../../../app/composables/perpusCore'
import { barisKatalog, wajibSiswa } from '../../../utils/perpus'
import { cariTeks } from '../../../utils/perpusTeks'

export default defineEventHandler(async (event) => {
  const { db, siswa } = await wajibSiswa(event)
  const b = (await barisKatalog(db)).find(x => x.id === getRouterParam(event, 'id'))
  if (!b || !terbukaUntuk(b, siswa)) throw createError({ statusCode: 404, statusMessage: 'Buku tidak ditemukan.' })
  if (b.akhir_pekan && !akhirPekanWib()) throw createError({ statusCode: 403, statusMessage: 'Buku ini hanya dapat dibuka Sabtu dan Minggu.' })
  if (formatBerkas(b.path_pdf) === 'epub') throw createError({ statusCode: 415, statusMessage: 'Format EPUB belum bisa dibaca di sini.' })
  const q = String(getQuery(event).q || '').trim().slice(0, 60)
  if (q.length < 3) throw createError({ statusCode: 400, statusMessage: 'Ketik minimal 3 huruf.' })
  const hasil = await cariTeks(b, q).catch((e) => {
    if (e?.statusCode) throw e
    throw createError({ statusCode: 422, statusMessage: 'Pencarian gagal. Coba lagi.' })
  })
  setHeader(event, 'Cache-Control', 'private, max-age=600')
  return { q, hasil }
})
