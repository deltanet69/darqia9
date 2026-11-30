import { gerbangKonten } from '../../../utils/kontenGate'
import { normalisasiJenjang } from '../../../../app/utils/kontenBerita'
import { BUCKET_BROSUR, MAKS_BROSUR, TIPE_BROSUR } from '../../../utils/spmbKonten'

// POST /api/admin/konten/spmb-brosur { jenjang, nama, tipe, ukuran } — URL unggah bertanda tangan.
// Browser mengunggah langsung ke Storage (brosur bisa beberapa MB, melebihi batas body serverless);
// path baru disimpan lewat PUT /api/admin/konten/spmb.
export default defineEventHandler(async (event) => {
  const { supabase } = await gerbangKonten(event, 'ubah')
  const body = await readBody(event).catch(() => null)
  const jenjang = normalisasiJenjang(body?.jenjang)
  if (!jenjang) throw createError({ statusCode: 400, statusMessage: 'Jenjang harus SMP atau SMK.' })
  if (!TIPE_BROSUR.includes(String(body?.tipe))) throw createError({ statusCode: 400, statusMessage: 'Brosur harus berupa PDF, JPG, PNG, atau WebP.' })
  const ukuran = Number(body?.ukuran)
  if (!ukuran || ukuran > MAKS_BROSUR) throw createError({ statusCode: 400, statusMessage: 'Ukuran brosur maksimal 10 MB.' })

  const { error: cekBucket } = await supabase.storage.getBucket(BUCKET_BROSUR)
  if (cekBucket) {
    const { error } = await supabase.storage.createBucket(BUCKET_BROSUR, { public: true, fileSizeLimit: MAKS_BROSUR, allowedMimeTypes: TIPE_BROSUR })
    if (error && !/already exists/i.test(error.message)) throw createError({ statusCode: 502, statusMessage: 'Penyimpanan brosur belum siap. Hubungi Administrator.' })
  }

  const aman = String(body?.nama || 'brosur').toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '').slice(-80) || 'brosur'
  const path = `${jenjang}/${Date.now()}-${aman}`
  const { data, error } = await supabase.storage.from(BUCKET_BROSUR).createSignedUploadUrl(path)
  if (error || !data) throw createError({ statusCode: 502, statusMessage: `URL unggah gagal dibuat: ${error?.message || ''}` })
  return { bucket: BUCKET_BROSUR, path: data.path, token: data.token }
})
