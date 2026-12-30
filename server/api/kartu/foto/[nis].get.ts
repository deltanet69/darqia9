import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../utils/wajibStaf'
import { NIS_FOTO_VALID, bacaFotoFolder } from '../../../utils/fotoSiswa'

// GET /api/kartu/foto/:nis — foto siswa untuk staf (cetak kartu ujian +
// kartu identitas di detail Keuangan). Hanya sesi guru/staf.
// Urutan sumber: folder foto per NIS, lalu pas foto dokumen SPMB untuk
// calon siswa yang belum punya berkas di folder itu.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const nis = getRouterParam(event, 'nis') || ''
  if (!NIS_FOTO_VALID.test(nis)) throw createError({ statusCode: 400, statusMessage: 'NIS tidak valid.' })

  const foto = await bacaFotoFolder(nis)
  if (foto) {
    setResponseHeader(event, 'Content-Type', foto.mime)
    setResponseHeader(event, 'Cache-Control', 'private, max-age=3600')
    return foto.buf
  }

  // Fallback calon SPMB: pas foto ada di dokumen pendaftaran (bucket privat),
  // disajikan lewat URL bertanda tangan seperti endpoint bukti SPMB.
  const admin = await serverSupabaseServiceRole(event)
  const pathFoto = async (kolom: string, nilai: string): Promise<string> => {
    const { data } = await admin.from('spmb_registrations')
      .select('dokumen').eq(kolom, nilai).is('deleted_at', null)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    const path = (data?.dokumen as Record<string, unknown> | null)?.foto
    return typeof path === 'string' ? path.trim() : ''
  }
  let path = await pathFoto('nis', nis)
  if (!path) {
    const { data: siswa } = await admin.from('students').select('id').eq('nis', nis).limit(1).maybeSingle()
    if (siswa?.id) path = await pathFoto('student_id', siswa.id)
  }
  if (!path || path.includes('..') || path.startsWith('/') || path.length > 300) {
    throw createError({ statusCode: 404, statusMessage: 'Foto siswa belum tersedia.' })
  }
  const { data, error } = await admin.storage.from('spmb-bukti').createSignedUrl(path, 3600)
  if (error || !data?.signedUrl) {
    throw createError({ statusCode: 404, statusMessage: 'Foto siswa belum tersedia.' })
  }
  return sendRedirect(event, data.signedUrl, 302)
})
