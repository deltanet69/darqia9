import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// POST /api/admin/spmb/flow/template — buat atau ubah template WA (dikelola admin, tersimpan di database).
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const nama = typeof b?.nama === 'string' ? b.nama.trim() : ''
  const jenis = typeof b?.jenis === 'string' ? b.jenis.trim() : 'Pengingat'
  const isi = typeof b?.isi === 'string' ? b.isi : ''
  if (!nama) throw createError({ statusCode: 400, statusMessage: 'Nama template wajib diisi.' })
  if (!isi.trim()) throw createError({ statusCode: 400, statusMessage: 'Isi pesan tidak boleh kosong.' })

  const admin = await serverSupabaseServiceRole(event)
  const id = typeof b?.id === 'string' && b.id ? b.id : null
  const hasil = id
    ? await admin.from('spmb_wa_templates').update({ nama, jenis, isi, updated_at: new Date().toISOString() }).eq('id', id).select('*').single()
    : await admin.from('spmb_wa_templates').insert({ nama, jenis, isi }).select('*').single()
  if (hasil.error) throw createError({ statusCode: 502, statusMessage: 'Template gagal disimpan: ' + hasil.error.message })
  return { ok: true, template: hasil.data }
})
