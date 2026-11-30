import { bukaUji, galat, galatDb, penugasanUji, sesiAktifUji, sisaDetikUji } from '../../utils/cbtUji'

export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const s = await sesiAktifUji(ctx, (await penugasanUji(ctx)).id)
  if (!s) throw galat(404, 'Atur pengujian terlebih dahulu.')
  let mulai = s.mulai_pada
  if (!mulai) {
    mulai = new Date().toISOString()
    const { error } = await ctx.db.from('uji_bank_sesi').update({ mulai_pada: mulai }).eq('id', s.id).is('mulai_pada', null)
    galatDb(error)
  }
  return { serverNow: new Date().toISOString(), mulaiPada: mulai, sisaDetik: sisaDetikUji({ mulai_pada: mulai, durasi: s.durasi }) }
})
