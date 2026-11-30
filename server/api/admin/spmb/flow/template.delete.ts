import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// DELETE /api/admin/spmb/flow/template — hapus template buatan admin.
// Template sistem (berkunci) tidak boleh dihapus agar tombol otomatis tetap bekerja.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' ? b.id : ''
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID template wajib diisi.' })
  const admin = await serverSupabaseServiceRole(event)
  const { data } = await admin.from('spmb_wa_templates').select('kunci').eq('id', id).maybeSingle()
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Template tidak ditemukan.' })
  if ((data as { kunci: string | null }).kunci) {
    throw createError({ statusCode: 400, statusMessage: 'Template sistem tidak dapat dihapus, hanya dapat diubah isinya.' })
  }
  const { error } = await admin.from('spmb_wa_templates').delete().eq('id', id)
  if (error) throw createError({ statusCode: 502, statusMessage: 'Template gagal dihapus: ' + error.message })
  return { ok: true }
})
