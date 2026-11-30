import { gerbangBankUji, galatDb, tabelSoal } from '../../utils/cbtUji'
import { hasilLaporan } from '../../../app/utils/cbtUji'

export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const { db, source, bankId } = await gerbangBankUji(event, q.source, q.bankId)
  const { data: pg, error } = await db.from('uji_bank_penguji').select('id, user_id').eq('source', source).eq('bank_id', bankId)
  galatDb(error)
  if (!pg?.length) return []
  const { data: sesi, error: e2 } = await db.from('uji_bank_sesi')
    .select('id, penguji_id, user_id, acak, jumlah, pelanggaran, mulai_pada, dikumpulkan, hasil, catatan')
    .in('penguji_id', pg.map((p: any) => p.id)).not('dikumpulkan', 'is', null).order('dikumpulkan', { ascending: false }).limit(200)
  galatDb(e2)
  if (!sesi?.length) return []

  const uids = [...new Set(sesi.map((s: any) => s.user_id))]
  const { data: prof } = await db.from('profiles').select('id, name, email').in('id', uids)
  const akun = new Map((prof || []).map((a: any) => [a.id, a]))
  const { data: soal, error: e3 } = await db.from(tabelSoal(source)).select('id, text, answer_key, jawaban_pasti').eq('bank_id', bankId).limit(5000)
  galatDb(e3)
  const peta = new Map((soal || []).map((s: any) => [s.id, s]))

  return sesi.map((s: any) => {
    const a: any = akun.get(s.user_id)
    return {
      id: s.id, penguji: a?.name || a?.email || '', email: a?.email || '', mulai: s.mulai_pada, dikumpulkan: s.dikumpulkan,
      acak: s.acak, jumlah: s.jumlah, pelanggaran: s.pelanggaran, hasil: hasilLaporan(s.hasil), catatan: s.catatan,
      soal: ((s.hasil?.soal || []) as any[]).map((r) => {
        const k: any = peta.get(r.q)
        return {
          q: r.q, nomor: r.nomor, tipe: r.tipe, teks: String(k?.text ?? '').slice(0, 200),
          kunci: String(k?.jawaban_pasti ?? '').trim() || (k?.answer_key ?? null), jawaban: r.jawaban, skor: r.skor
        }
      })
    }
  })
})
