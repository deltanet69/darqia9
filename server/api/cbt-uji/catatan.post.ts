import { UUID_UJI, bukaUji, galat, galatDb } from '../../utils/cbtUji'

export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const { sesiId, catatan } = ctx.body
  if (typeof sesiId !== 'string' || !UUID_UJI.test(sesiId) || typeof catatan !== 'string' || catatan.length > 4000) {
    throw galat(400, 'Catatan tidak valid (maksimal 4000 karakter).')
  }
  const { data, error } = await ctx.db.from('uji_bank_sesi').update({ catatan }).eq('id', sesiId).eq('user_id', ctx.uid).select('id')
  galatDb(error)
  if (!data?.length) throw galat(404, 'Sesi pengujian tidak ditemukan.')
  return { ok: true }
})
