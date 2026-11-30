import { gerbangBankUji, galatDb } from '../../utils/cbtUji'

export default defineEventHandler(async (event) => {
  const q = getQuery(event)
  const { db, source, bankId } = await gerbangBankUji(event, q.source, q.bankId)
  const { data: akunRows, error } = await db.from('profiles').select('id, name, email').order('name', { ascending: true }).limit(5000)
  galatDb(error)
  const akun = (akunRows || []).map((a: any) => ({ id: a.id, nama: a.name || a.email, email: a.email }))
  const peta = new Map(akun.map(a => [a.id, a]))
  const { data: pg, error: e2 } = await db.from('uji_bank_penguji').select('id, user_id').eq('source', source).eq('bank_id', bankId).order('created_at')
  galatDb(e2)
  return {
    penguji: (pg || []).map((p: any) => ({ id: p.id, userId: p.user_id, nama: peta.get(p.user_id)?.nama || '', email: peta.get(p.user_id)?.email || '' })),
    akun
  }
})
