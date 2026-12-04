import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { MAPEL_UMUM, mapelSpmb } from '../../../../../app/utils/spmbFlowCore'

// DELETE /api/admin/spmb/flow/soal
//   { id }                  -> hapus satu soal
//   { jenjang, mapel? }     -> hapus semua soal bank jenjang itu (atau satu mapel saja; 'Umum' = soal tanpa mapel)
// Hasil tes yang sudah masuk tidak terpengaruh (spmb_tes menyimpan salinan soalnya sendiri).
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const admin = await serverSupabaseServiceRole(event)
  const id = typeof b?.id === 'string' ? b.id : ''
  if (id) {
    const { error } = await admin.from('spmb_soal').delete().eq('id', id)
    if (error) throw createError({ statusCode: 502, statusMessage: 'Soal gagal dihapus: ' + error.message })
    return { ok: true, jumlah: 1 }
  }
  if (b?.jenjang !== 'SMP' && b?.jenjang !== 'SMK') throw createError({ statusCode: 400, statusMessage: 'ID soal atau jenjang wajib diisi.' })
  const { data: sets } = await admin.from('spmb_set_soal').select('id').eq('jenjang', b.jenjang)
  const ids = (sets || []).map((s: { id: string }) => s.id)
  if (!ids.length) return { ok: true, jumlah: 0 }
  let q = admin.from('spmb_soal').delete({ count: 'exact' }).in('set_id', ids)
  if (b.mapel === MAPEL_UMUM) q = q.is('mapel', null)
  else if (b.mapel) {
    const mapel = mapelSpmb(b.mapel)
    if (!mapel) throw createError({ statusCode: 400, statusMessage: 'Mata pelajaran tidak dikenal.' })
    q = q.eq('mapel', mapel)
  }
  const { error, count } = await q
  if (error) throw createError({ statusCode: 502, statusMessage: 'Soal gagal dihapus: ' + error.message })
  return { ok: true, jumlah: count || 0 }
})
