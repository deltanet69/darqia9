import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// DELETE /api/admin/spmb/flow/soal — hapus satu soal dari Bank Soal SPMB.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' ? b.id : ''
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID soal wajib diisi.' })
  const admin = await serverSupabaseServiceRole(event)
  const { error } = await admin.from('spmb_soal').delete().eq('id', id)
  if (error) throw createError({ statusCode: 502, statusMessage: 'Soal gagal dihapus: ' + error.message })
  return { ok: true }
})
