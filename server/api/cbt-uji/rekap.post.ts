import { bukaUji, galatDb, petaBankUji, type PengujiBaris, type SesiBaris } from '../../utils/cbtUji'

export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const { db, uid } = ctx
  const { data, error } = await db.from('uji_bank_sesi').select('id, penguji_id, mulai_pada, dikumpulkan, pelanggaran, hasil')
    .eq('user_id', uid).not('dikumpulkan', 'is', null).order('dikumpulkan', { ascending: false }).limit(50)
  galatDb(error)
  const sesi = (data || []) as Pick<SesiBaris, 'id' | 'penguji_id' | 'mulai_pada' | 'dikumpulkan' | 'pelanggaran' | 'hasil'>[]
  if (!sesi.length) return []
  const { data: pg, error: e2 } = await db.from('uji_bank_penguji').select('id, source, bank_id, user_id').in('id', [...new Set(sesi.map(s => s.penguji_id))])
  galatDb(e2)
  const bank = await petaBankUji(db, (pg || []) as PengujiBaris[])
  return sesi.filter(s => bank.has(s.penguji_id)).map((s) => {
    const b = bank.get(s.penguji_id)
    return {
      source: 'uji', id: s.id, nama: b.name || b.code, mapel: b.subject, jenis: 'uji', mulai: s.mulai_pada,
      statusSiswa: 'selesai', dikumpulkan: s.dikumpulkan, pelanggaran: s.pelanggaran, nilai: s.hasil?.nilai ?? null, menunggu: false
    }
  })
})
