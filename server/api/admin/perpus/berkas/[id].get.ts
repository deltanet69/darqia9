// GET /api/admin/perpus/berkas/:id[?unduh=1] — berkas buku untuk staf di portal admin (baca di tab baru atau unduh).
// Hak "Lihat" modul Perpustakaan Digital cukup; buku nonaktif tetap bisa dibuka, jadwal akhir pekan siswa tidak berlaku.
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { formatBerkas } from '../../../../../app/composables/perpusCore'
import { jalurBerkas } from '../../../../utils/perpus'
import { pdfContoh } from '../../../../utils/perpusContoh'
import { gerbangAdminUsers } from '../../../../utils/adminUsersGate'

export default defineEventHandler(async (event) => {
  const { supabase: db } = await gerbangAdminUsers(event, 'lihat', 'Perpustakaan Digital')
  const { data: b } = await db.from('perpus_buku').select('*').eq('id', getRouterParam(event, 'id')).maybeSingle()
  if (!b) throw createError({ statusCode: 404, statusMessage: 'Buku tidak ditemukan.' })
  const path = jalurBerkas(b.path_pdf)
  const info = path ? await stat(path).catch(() => null) : null
  // dev lokal: berkas asli tidak ada di laptop -> PDF contoh
  const contoh = !info?.isFile() && import.meta.dev ? pdfContoh(b) : null
  if (!contoh && (!path || !info?.isFile())) throw createError({ statusCode: 404, statusMessage: 'Berkas buku belum tersedia.' })

  const epub = formatBerkas(b.path_pdf) === 'epub'
  const nama = `${String(b.slug_file || b.judul).replace(/[^\w.-]+/g, '-').slice(0, 80)}.${epub ? 'epub' : 'pdf'}`
  setHeader(event, 'Content-Type', epub ? 'application/epub+zip' : 'application/pdf')
  setHeader(event, 'Content-Disposition', `${epub || getQuery(event).unduh ? 'attachment' : 'inline'}; filename="${nama}"`)
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Content-Length', contoh ? contoh.length : info!.size)
  return contoh ?? sendStream(event, createReadStream(path!))
})
