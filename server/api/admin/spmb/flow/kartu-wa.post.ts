import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// POST /api/admin/spmb/flow/kartu-wa — simpan PNG kartu tes (dirender di browser
// admin, sama persis dengan kartu cetak) agar dilampirkan pada WA Kirim Link Tes.
// Beban server ringan: hanya meneruskan berkas ke storage, tanpa render di server.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regId = typeof b?.regId === 'string' ? b.regId.trim() : ''
  const png = typeof b?.png === 'string' ? b.png : ''
  if (!/^[A-Za-z0-9-]{6,40}$/.test(regId)) throw createError({ statusCode: 400, statusMessage: 'ID pendaftaran tidak valid.' })
  if (!png || png.length > 3_000_000) throw createError({ statusCode: 400, statusMessage: 'Berkas kartu tidak valid.' })
  const berkas = Buffer.from(png, 'base64')
  // Tanda tangan PNG: 89 50 4E 47
  if (berkas.length < 8 || berkas[0] !== 0x89 || berkas[1] !== 0x50 || berkas[2] !== 0x4e || berkas[3] !== 0x47) {
    throw createError({ statusCode: 400, statusMessage: 'Berkas kartu bukan gambar PNG.' })
  }
  const admin = await serverSupabaseServiceRole(event)
  const { error } = await admin.storage.from('spmb-bukti')
    .upload(`${regId}/kartu-tes.png`, berkas, { contentType: 'image/png', upsert: true })
  if (error) throw createError({ statusCode: 502, statusMessage: 'Kartu gagal disimpan: ' + error.message })
  return { ok: true }
})
