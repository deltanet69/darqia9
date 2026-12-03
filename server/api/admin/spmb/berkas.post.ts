import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../utils/wajibStaf'

// Daftar semua berkas pendaftar (bukti bayar, bukti pendaftaran, dokumen pendukung) beserta URL bertanda tangan
// berumur 1 jam, untuk ekspor ZIP lengkap di panel admin. Bucket 'spmb-bukti' privat, jadi hanya staf.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const body = await readBody<{ ids?: unknown }>(event)
  const ids = Array.isArray(body?.ids) ? body.ids.map(String).filter(id => /^SPMB\d{2}-(SMP|SMK)-[A-Z0-9]{6}$/.test(id)) : []
  if (!ids.length || ids.length > 1000) throw createError({ statusCode: 400, statusMessage: 'Daftar ID pendaftar tidak valid.' })

  const admin = await serverSupabaseServiceRole(event)
  const bucket = admin.storage.from('spmb-bukti')
  const daftar = async (folder: string) => (await bucket.list(folder, { limit: 1000 })).data || []
  const perId = await Promise.all(ids.map(async (id) => {
    const isi = await Promise.all((await daftar(id)).map(async f => f.id
      ? [`${id}/${f.name}`]
      // Entri tanpa id = subfolder (mis. "dokumen").
      : (await daftar(`${id}/${f.name}`)).filter(g => g.id).map(g => `${id}/${f.name}/${g.name}`)))
    return isi.flat()
  }))
  const paths = perId.flat()
  if (!paths.length) return { berkas: [] }
  const { data, error } = await bucket.createSignedUrls(paths, 3600)
  if (error) throw createError({ statusCode: 502, statusMessage: `Gagal menyiapkan tautan berkas: ${error.message}` })
  return { berkas: (data || []).filter(d => d.signedUrl && d.path).map(d => ({ path: d.path as string, url: d.signedUrl })) }
})
