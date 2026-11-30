import { bukaUji, galat, galatDb, gabungJawabanUji, penugasanUji, sesiAktifUji, sisaDetikUji } from '../../utils/cbtUji'

export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const s = await sesiAktifUji(ctx, (await penugasanUji(ctx)).id)
  if (!s) throw galat(403, 'Pengujian sudah dikumpulkan.')
  const jawaban = gabungJawabanUji(s, ctx.body.jawaban)
  const { error } = await ctx.db.from('uji_bank_sesi').update({ jawaban }).eq('id', s.id).is('dikumpulkan', null)
  galatDb(error)
  return { ok: true, waktuHabis: s.mulai_pada ? (sisaDetikUji(s) ?? 1) <= 0 : false }
})
