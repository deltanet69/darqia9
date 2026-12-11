import { argumenSiswa, bacaBodySiswa, rpcSiswa } from '../../utils/cbtSiswa'

// Klaim slot Susulan Tambahan yang sedang berlangsung (0157): server menetapkan
// jendela susulan penugasan = slot itu + pengawas standby, membuka status
// selesai/terkumpul paksa (pola 0156). Gerbang aplikasi tetap ditegakkan
// siapkan/mulai saat siswa benar-benar masuk ujian.
export default defineEventHandler(async (event) => {
  const b = await bacaBodySiswa(event)
  if (!b.slotId || !b.assignmentId) {
    throw createError({ statusCode: 400, statusMessage: 'Data slot susulan tambahan tidak valid.' })
  }
  try {
    return await rpcSiswa(event, 'cbt_siswa_klaim_susulan_tambahan', {
      ...argumenSiswa(b), p_slot_id: b.slotId, p_assignment_id: b.assignmentId
    }, b)
  } catch (e: any) {
    if (e?.statusCode === 503) {
      throw createError({ statusCode: 503, statusMessage: 'Ujian Susulan Tambahan belum aktif. Hubungi panitia ujian.' })
    }
    throw e
  }
})
