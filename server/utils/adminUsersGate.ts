import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'
import { adalahAdminMetadata } from '../../app/utils/roleMetadata'

export const PRIMARY_SUPERADMIN_EMAIL = 'betadev94@gmail.com'
export const MODUL_MANAJEMEN_USER = 'Manajemen User'

// Gerbang bersama endpoint /api/admin/users: sesi valid + secret key server
// + hak kelola menurut (berurutan) email utama, role metadata auth lama,
// peran terkunci RBAC (Superadmin: semua aksi), atau matriks izin RBAC
// untuk modul Manajemen User (atau modul lain lewat parameter `modul`) sesuai aksi ('lihat' | 'buat' | 'ubah' | 'hapus').
// opsi.cakupanSemua: endpoint data seluruh jenjang (sync spreadsheet, akses
// portal ortu) menolak peran bercakupan 'sendiri' (wali kelas, 26 Des 2026)
// walau izin Lihat/Ubah modulnya ada.
export const gerbangAdminUsers = async (event: any, aksi: string, modul: string = MODUL_MANAJEMEN_USER, opsi: { cakupanSemua?: boolean } = {}) => {
  let claims
  try {
    claims = await serverSupabaseUser(event)
  } catch {
    throw createError({ statusCode: 401, statusMessage: 'Sesi admin tidak valid.' })
  }
  if (!claims?.sub) {
    throw createError({ statusCode: 401, statusMessage: 'Sesi admin tidak valid.' })
  }

  let supabase
  try {
    supabase = serverSupabaseServiceRole(event)
  } catch {
    throw createError({
      statusCode: 503,
      statusMessage: 'Secret key Supabase belum dikonfigurasi di server.'
    })
  }

  const { data: callerData, error: callerError } = await supabase.auth.admin.getUserById(claims.sub)
  const caller = callerData?.user
  if (callerError || !caller?.email) {
    throw createError({ statusCode: 401, statusMessage: 'Akun admin tidak dapat diverifikasi.' })
  }

  const email = caller.email.toLowerCase()
  const konteks = { supabase, caller, uid: String(claims.sub), email }
  // Role metadata hanya dari app_metadata (resmi server); user_metadata bisa
  // diedit pemilik akun sendiri, tidak pernah jadi dasar hak admin.
  if (email === PRIMARY_SUPERADMIN_EMAIL || adalahAdminMetadata(caller)) return konteks

  try {
    const { data: guru } = await supabase.from('teachers').select('id').eq('user_id', claims.sub).maybeSingle()
    const subjek = [String(claims.sub), guru?.id ? String(guru.id) : null].filter(Boolean) as string[]
    const { data: tugas } = await supabase.from('rbac_assignments').select('peran_id').in('subjek_id', subjek)
    const peranIds = [...new Set((tugas || []).map((t: any) => String(t.peran_id)))]
    if (peranIds.length) {
      const { data: peranTerkunci } = await supabase.from('rbac_roles').select('id').in('id', peranIds).eq('terkunci', true)
      if (peranTerkunci?.length) return konteks
      const { data: izin } = await supabase
        .from('rbac_permissions')
        .select('peran_id')
        .in('peran_id', peranIds)
        .eq('modul', modul)
        .eq(aksi, true)
      if (izin?.length) {
        if (opsi.cakupanSemua) {
          const { data: cakupan } = await supabase
            .from('rbac_permissions')
            .select('cakupan')
            .in('peran_id', peranIds)
            .eq('modul', modul)
          if ((cakupan || []).some((r: any) => r.cakupan === 'sendiri')) {
            throw createError({ statusCode: 403, statusMessage: 'Akun cakupan rombel sendiri tidak bisa mengakses data seluruh siswa.' })
          }
        }
        return konteks
      }
    }
  } catch (e: any) {
    if (e?.statusCode) throw e
    /* tabel RBAC belum tersedia — gerbang lama tetap berlaku */
  }

  throw createError({ statusCode: 403, statusMessage: 'Akun tidak memiliki hak mengelola pengguna.' })
}
