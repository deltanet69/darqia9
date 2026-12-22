import { gerbangAdminUsers } from '../../../../utils/adminUsersGate'
import { catatLogServer } from '../../../../utils/catatLogServer'
import { simpanSetinganTahapAwal } from '../../../../utils/spmbTahapAwal'
import { setinganTahapAwalLengkap } from '../../../../../app/utils/spmbTahapAwalCore'

// PUT /api/admin/spmb/flow/tahap-awal — simpan setingan Pembayaran Tahap Awal
// (nominal SMP/SMK/jurusan, batas bayar, cara bayar, bukti, lewat batas,
// saklar kirim otomatis). Hanya superadmin/pengelola SPMB (gerbang yang sama
// dengan kirim akses portal: app_metadata/RBAC, fail-closed).
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const { supabase: db, caller, uid, email } = await gerbangAdminUsers(event, 'ubah', 'SPMB')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  if (!b || typeof b !== 'object') throw createError({ statusCode: 400, statusMessage: 'Setingan tidak valid.' })
  const setingan = await simpanSetinganTahapAwal(db, b)
  await catatLogServer(db, { id: uid, nama: caller.user_metadata?.name || email }, 'SPMB', 'ubah setingan pembayaran tahap awal',
    `SMP ${setingan.nominalSmp}, SMK ${setingan.nominalSmk}, batas ${setingan.batasMode === 'tanggal' ? setingan.batasTanggal : setingan.batasHari + ' hari'}`)
  return { ok: true, setingan, lengkap: setinganTahapAwalLengkap(setingan) }
})
