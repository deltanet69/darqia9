import { UUID_UJI, gerbangBankUji, galat, galatDb } from '../../utils/cbtUji'

// Set penuh: yang baru ditambah, yang tak ada di daftar dihapus (sesinya ikut terhapus lewat cascade).
export default defineEventHandler(async (event) => {
  const b = await readBody(event).catch(() => null)
  const { db, source, bankId, uid } = await gerbangBankUji(event, b?.source, b?.bankId)
  const ids: unknown = b?.userIds
  if (!Array.isArray(ids) || ids.length > 500 || ids.some(i => typeof i !== 'string' || !UUID_UJI.test(i))) throw galat(400, 'Daftar penguji tidak valid.')
  const baru = [...new Set(ids as string[])]

  const { data: ada, error } = await db.from('uji_bank_penguji').select('id, user_id').eq('source', source).eq('bank_id', bankId)
  galatDb(error)
  const sudah = new Set((ada || []).map((r: any) => r.user_id))
  const hapus = (ada || []).filter((r: any) => !baru.includes(r.user_id)).map((r: any) => r.id)
  if (hapus.length) galatDb((await db.from('uji_bank_penguji').delete().in('id', hapus)).error)
  const tambah = baru.filter(u => !sudah.has(u)).map(user_id => ({ source, bank_id: bankId, user_id, dibuat_oleh: uid }))
  if (tambah.length) {
    const { error: e3 } = await db.from('uji_bank_penguji').insert(tambah)
    if (e3?.code === '23503') throw galat(400, 'Ada akun penguji yang tidak ditemukan.')
    galatDb(e3)
  }
  return { ok: true }
})
