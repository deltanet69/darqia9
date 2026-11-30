import { serverSupabaseServiceRole } from '#supabase/server'
import { normalisasiJenjang } from '../../../app/utils/kontenBerita'
import { bentukSpmbKonten } from '../../utils/spmbKonten'

// GET /api/konten/spmb?jenjang=smp|smk — brosur & persyaratan untuk halaman profil SPMB.
// Gagal/tabel belum ada => { brosur: null, persyaratan: null } dan website memakai daftar bawaan.
export default defineEventHandler(async (event) => {
  const jenjang = normalisasiJenjang(getQuery(event).jenjang)
  if (!jenjang) throw createError({ statusCode: 400, statusMessage: 'Parameter jenjang harus smp atau smk.' })

  let db: any
  try {
    db = serverSupabaseServiceRole(event)
  } catch {
    return { brosur: null, persyaratan: null }
  }
  const { data, error } = await db.from('website_spmb_konten').select('*').eq('jenjang', jenjang.toUpperCase()).maybeSingle()
  if (error) {
    console.error('[konten/spmb] gagal memuat:', error.message)
    return { brosur: null, persyaratan: null }
  }
  setResponseHeader(event, 'Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  return bentukSpmbKonten(db, data)
})
