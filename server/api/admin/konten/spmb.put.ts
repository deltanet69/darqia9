import { gerbangKonten } from '../../../utils/kontenGate'
import { normalisasiJenjang } from '../../../../app/utils/kontenBerita'
import { BUCKET_BROSUR, bentukSpmbKonten, galatMigrasiSpmbKonten, galatTabelSpmbKonten, type Syarat } from '../../../utils/spmbKonten'

// PUT /api/admin/konten/spmb { jenjang, persyaratan: [{judul, keterangan}], brosur?: {path, nama} | null }
// brosur tidak dikirim = tetap; null = hapus; objek = ganti (berkas lama dibuang dari Storage).
export default defineEventHandler(async (event) => {
  const { supabase, uid } = await gerbangKonten(event, 'ubah')
  const body = await readBody(event).catch(() => null)
  const jenjang = normalisasiJenjang(body?.jenjang)?.toUpperCase()
  if (!jenjang) throw createError({ statusCode: 400, statusMessage: 'Jenjang harus SMP atau SMK.' })

  if (!Array.isArray(body?.persyaratan) || body.persyaratan.length > 30) {
    throw createError({ statusCode: 400, statusMessage: 'Persyaratan harus berupa daftar (maksimal 30 butir).' })
  }
  const persyaratan: Syarat[] = body.persyaratan
    .map((s: any) => ({ judul: String(s?.judul || '').trim().slice(0, 150), keterangan: String(s?.keterangan || '').trim().slice(0, 300) }))
    .filter((s: Syarat) => s.judul)

  const { data: lama, error: galatLama } = await supabase.from('website_spmb_konten').select('*').eq('jenjang', jenjang).maybeSingle()
  if (galatLama) {
    if (galatTabelSpmbKonten(galatLama)) throw galatMigrasiSpmbKonten()
    throw createError({ statusCode: 502, statusMessage: 'Konten SPMB gagal dimuat.' })
  }

  const baris: Record<string, any> = { jenjang, persyaratan, updated_at: new Date().toISOString(), updated_by: uid }
  if (body.brosur === null) {
    baris.brosur_path = null
    baris.brosur_nama = null
  } else if (body.brosur) {
    const path = String(body.brosur.path || '')
    // path hanya boleh milik folder jenjang ini (hasil endpoint spmb-brosur)
    if (!path.startsWith(`${jenjang.toLowerCase()}/`) || path.includes('..')) {
      throw createError({ statusCode: 400, statusMessage: 'Berkas brosur tidak valid.' })
    }
    baris.brosur_path = path
    baris.brosur_nama = String(body.brosur.nama || 'Brosur SPMB').trim().slice(0, 150)
  }

  const { data, error } = await supabase.from('website_spmb_konten').upsert(baris).select('*').single()
  if (error) {
    if (galatTabelSpmbKonten(error)) throw galatMigrasiSpmbKonten()
    throw createError({ statusCode: 502, statusMessage: 'Konten SPMB gagal disimpan.' })
  }
  if (lama?.brosur_path && 'brosur_path' in baris && baris.brosur_path !== lama.brosur_path) {
    await supabase.storage.from(BUCKET_BROSUR).remove([lama.brosur_path])
  }
  return bentukSpmbKonten(supabase, data)
})
