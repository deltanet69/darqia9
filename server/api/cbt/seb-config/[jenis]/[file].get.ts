import { sajikanConfigSeb } from '../../../../utils/sebConfig'

// GET /api/cbt/seb-config/ruang/<id>.seb atau /kelas/<id>.seb
// QR dibuka sebagai sebs://<host>/api/cbt/seb-config/ruang/<id>.seb: SEB mengunduh config dari
// https://<host>/... yang sama. Tanpa query string, karena query pada tautan seb(s):// dianggap
// parameter tambahan untuk Start URL, bukan bagian dari URL config.
export default defineEventHandler(async (event) => {
  const jenis = getRouterParam(event, 'jenis')
  const file = getRouterParam(event, 'file') || ''
  if (jenis !== 'ruang' && jenis !== 'kelas') {
    throw createError({ statusCode: 404, statusMessage: 'Tautan config SEB tidak ditemukan.' })
  }
  return sajikanConfigSeb(event, jenis === 'kelas', file.replace(/\.seb$/i, ''))
})
