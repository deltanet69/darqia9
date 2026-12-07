import { ambilGambarSoal } from '../../utils/cbtSiswa'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const HASH = /^[0-9a-f]{12}$/

export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const s = typeof q.s === 'string' ? q.s : ''
  const id = typeof q.id === 'string' ? q.id : ''
  const v = typeof q.v === 'string' ? q.v : ''
  if ((s !== 'cbt' && s !== 'ujian_harian') || !UUID.test(id) || !HASH.test(v)) {
    throw createError({ statusCode: 400, statusMessage: 'Parameter gambar tidak valid.' })
  }
  const img = await ambilGambarSoal(event, s, id, v)
  if (!img) throw createError({ statusCode: 404, statusMessage: 'Gambar tidak ditemukan.' })
  setResponseHeader(event, 'Content-Type', img.mime)
  setResponseHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  return img.buf
})
