import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// POST /api/admin/spmb/flow/set-soal — buat set soal baru atau ganti nama set.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const nama = typeof b?.nama === 'string' ? b.nama.trim() : ''
  if (!nama) throw createError({ statusCode: 400, statusMessage: 'Nama set soal wajib diisi.' })
  const admin = await serverSupabaseServiceRole(event)
  const id = typeof b?.id === 'string' && b.id ? b.id : null
  if (id) {
    const { data, error } = await admin.from('spmb_set_soal').update({ nama }).eq('id', id).select('*').single()
    if (error) throw createError({ statusCode: 502, statusMessage: 'Set soal gagal disimpan: ' + error.message })
    return { ok: true, set: data }
  }
  const jenjang = b?.jenjang === 'SMK' ? 'SMK' : 'SMP'
  const { data, error } = await admin.from('spmb_set_soal').insert({ nama, jenjang }).select('*').single()
  if (error) throw createError({ statusCode: 502, statusMessage: 'Set soal gagal dibuat: ' + error.message })
  return { ok: true, set: data }
})
