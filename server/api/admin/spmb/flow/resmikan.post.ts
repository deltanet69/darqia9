import { gerbangAdminUsers } from '../../../../utils/adminUsersGate'
import { catatLogServer } from '../../../../utils/catatLogServer'
import { salinFotoSiswa } from '../../../../utils/fotoSiswa'

// POST /api/admin/spmb/flow/resmikan { studentId, nis }
// Tetapkan NIS resmi untuk Siswa SPMB: NIS sementara diganti di data siswa, pendaftaran, dan seluruh catatan
// keuangan dalam satu transaksi (fungsi database spmb_resmikan_siswa, migrasi 0118). Status siswa jadi Aktif.
const UUID = /^[0-9a-f-]{36}$/i

export default defineEventHandler(async (event) => {
  const { supabase: db, caller, uid, email } = await gerbangAdminUsers(event, 'ubah', 'SPMB')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const studentId = typeof b?.studentId === 'string' ? b.studentId : ''
  const nis = typeof b?.nis === 'string' ? b.nis.trim() : ''
  if (!UUID.test(studentId)) throw createError({ statusCode: 400, statusMessage: 'Siswa tidak valid.' })
  // Angka saja, sama dengan aturan foto siswa (nama berkas = NIS).
  if (!/^\d{4,20}$/.test(nis)) throw createError({ statusCode: 400, statusMessage: 'NIS resmi harus berupa angka 4 sampai 20 digit.' })

  const { data, error } = await db.rpc('spmb_resmikan_siswa', { p_student_id: studentId, p_nis_baru: nis })
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') throw createError({ statusCode: 503, statusMessage: 'Fitur belum siap. Jalankan migrasi 0118_spmb_resmikan_siswa.sql di Supabase.' })
    if (error.code === '23505') throw createError({ statusCode: 409, statusMessage: `NIS ${nis} sudah dipakai.` })
    if (error.code === 'P0001') throw createError({ statusCode: 400, statusMessage: error.message })
    throw createError({ statusCode: 500, statusMessage: 'NIS resmi gagal ditetapkan.' })
  }
  const h = data as { nis_lama: string, nis_baru: string, grade: string, nama: string }
  // Foto anak lanjutan disalin ke nama NIS sementara saat penempatan;
  // ikutkan ke NIS resmi (best-effort, tidak menggagalkan penetapan).
  await salinFotoSiswa(h.nis_lama, h.nis_baru)
  await catatLogServer(db, { id: uid, nama: caller.user_metadata?.name || email }, 'SPMB', 'tetapkan NIS resmi', `${h.nama} (${h.grade}): ${h.nis_lama} -> ${h.nis_baru}`)
  return { ok: true, ...h }
})
