import { serverSupabaseServiceRole, serverSupabaseUser } from '#supabase/server'
import { PRIMARY_SUPERADMIN_EMAIL } from '../../../utils/adminUsersGate'

const ADMIN_ROLES = new Set(['superadmin', 'super_admin', 'admin'])

// POST /api/admin/cbt/kode-buka { ids: string[] } -> { kode: [{ id, unlock_code }] }
// Hanya untuk sesi staf berizin lihat Manajemen Ujian (role Guru Pengajar termasuk, sesuai RBAC),
// Superadmin, atau akun guru tanpa penugasan RBAC (di aplikasi diperlakukan sebagai Guru Pengajar).
export default defineEventHandler(async (event) => {
  let claims: any = null
  try { claims = await serverSupabaseUser(event) } catch { claims = null }
  if (!claims?.sub) throw createError({ statusCode: 401, statusMessage: 'Silakan masuk terlebih dahulu.' })

  const body = await readBody(event).catch(() => null)
  const ids = Array.isArray(body?.ids)
    ? [...new Set(body.ids.map((id: unknown) => String(id)).filter(Boolean))].slice(0, 500)
    : []
  if (!ids.length) return { kode: [] }

  let supabase: any
  try {
    supabase = serverSupabaseServiceRole(event)
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'Secret key Supabase belum dikonfigurasi di server.' })
  }

  const { data: callerData, error: callerError } = await supabase.auth.admin.getUserById(claims.sub)
  const caller = callerData?.user
  if (callerError || !caller?.email) {
    throw createError({ statusCode: 401, statusMessage: 'Akun admin tidak dapat diverifikasi.' })
  }
  const email = caller.email.toLowerCase()
  const metaRole = String(caller.app_metadata?.role || caller.user_metadata?.role || '').trim().toLowerCase()

  let boleh = email === PRIMARY_SUPERADMIN_EMAIL || ADMIN_ROLES.has(metaRole)
  if (!boleh) {
    const { data: guru } = await supabase.from('teachers').select('id').eq('user_id', claims.sub).maybeSingle()
    const subjek = [String(claims.sub), guru?.id ? String(guru.id) : null].filter(Boolean) as string[]
    const { data: tugas } = await supabase.from('rbac_assignments').select('peran_id').in('subjek_id', subjek)
    let peranIds = [...new Set((tugas || []).map((t: any) => String(t.peran_id)))]
    if (!peranIds.length && guru?.id) {
      const { data: peranGuru } = await supabase.from('rbac_roles').select('id').eq('kunci', 'guru_pengajar').maybeSingle()
      if (peranGuru?.id) peranIds = [String(peranGuru.id)]
    }
    if (peranIds.length) {
      const { data: peranTerkunci } = await supabase.from('rbac_roles').select('id').in('id', peranIds).eq('terkunci', true)
      if (peranTerkunci?.length) boleh = true
      else {
        const { data: izin } = await supabase
          .from('rbac_permissions')
          .select('peran_id')
          .in('peran_id', peranIds)
          .in('modul', ['Manajemen CBT/management', 'Manajemen CBT'])
          .eq('lihat', true)
        boleh = !!izin?.length
      }
    }
  }
  if (!boleh) {
    throw createError({ statusCode: 403, statusMessage: 'Akun tidak memiliki hak melihat kode buka pelanggaran.' })
  }

  const { data, error } = await supabase
    .from('exam_violations')
    .select('id, unlock_code')
    .in('id', ids)
    .eq('locked', true)
  if (error) throw createError({ statusCode: 500, statusMessage: 'Kode buka pelanggaran gagal dibaca.' })
  return { kode: data ?? [] }
})
