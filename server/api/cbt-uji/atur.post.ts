import { bacaOpsiUji, pilihSoalUji } from '../../../app/utils/cbtUji'
import { bukaUji, galat, galatDb, penugasanUji, tabelSoal } from '../../utils/cbtUji'

// Menyusun sesi uji: memilih soal dari bank sesuai opsi. Tidak boleh saat ada sesi yang sedang berjalan.
export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const p = await penugasanUji(ctx)
  const opsi = bacaOpsiUji(ctx.body)

  const { data: jalan, error: e1 } = await ctx.db.from('uji_bank_sesi').select('id').eq('penguji_id', p.id).not('mulai_pada', 'is', null).is('dikumpulkan', null).limit(1)
  galatDb(e1)
  if (jalan?.length) throw galat(409, 'Masih ada pengujian yang berjalan.')
  const { error: e2 } = await ctx.db.from('uji_bank_sesi').delete().eq('penguji_id', p.id).is('mulai_pada', null).is('dikumpulkan', null)
  galatDb(e2)

  const { data: soal, error: e3 } = await ctx.db.from(tabelSoal(p.source)).select('id, type, number').eq('bank_id', p.bank_id).limit(5000)
  galatDb(e3)
  const ids = pilihSoalUji(soal || [], opsi)
  if (!ids.length) throw galat(400, 'Tidak ada soal yang dipilih.')

  const { error: e4 } = await ctx.db.from('uji_bank_sesi').insert({
    penguji_id: p.id, user_id: ctx.uid, acak: opsi.acak,
    jumlah: { pg: opsi.pg, isian: opsi.isian, esai: opsi.esai, interaktif: opsi.interaktif }, soal_ids: ids
  })
  if (e4?.code === '23505') throw galat(409, 'Masih ada pengujian yang berjalan.')
  galatDb(e4)
  return { ok: true, jumlahSoal: ids.length }
})
