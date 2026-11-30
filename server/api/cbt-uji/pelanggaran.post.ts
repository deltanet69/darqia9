import { bukaUji, galat, galatDb, penugasanUji, sesiAktifUji } from '../../utils/cbtUji'

export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const p = await penugasanUji(ctx)
  // Penambahan bersyarat (compare-and-set) agar pelanggaran serentak tidak saling menimpa.
  for (let i = 0; i < 5; i++) {
    const s = await sesiAktifUji(ctx, p.id)
    if (!s) throw galat(403, 'Pengujian sudah dikumpulkan.')
    const pelanggaran = s.pelanggaran + 1
    const { data, error } = await ctx.db.from('uji_bank_sesi').update({ pelanggaran }).eq('id', s.id).eq('pelanggaran', s.pelanggaran).is('dikumpulkan', null).select('id')
    galatDb(error)
    if (data?.length) return { pelanggaran, terkunci: pelanggaran >= 3 }
  }
  throw galat(409, 'Pelanggaran gagal dicatat. Coba lagi.')
})
