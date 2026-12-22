import { guruDariSesi, PESAN_SQL_0186, tabelPengujianAda } from '../../utils/spmbPengujian'
import { statusPengujian, sisaDetikPengujian } from '../../../app/utils/spmbPengujianCore'

// GET /api/spmb-pengujian/tugas — assignment milik guru yang login saja.
// Kepemilikan dicek di server dari teachers.user_id sesi; guru lain tidak
// pernah menerima baris assignment orang lain.
export default defineEventHandler(async (event) => {
  const { supabase, guru } = await guruDariSesi(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  if (!guru) return { siap: true, guru: null, tugas: [], pesan: 'Akun ini belum tertaut ke data guru, jadi tugas pengujian tidak dapat ditampilkan. Hubungi Superadmin.' }

  const { data, error } = await supabase.from('spmb_pengujian_assignment')
    .select('*').eq('guru_user_id', guru.user_id).order('batas_at')
  if (!tabelPengujianAda(error)) return { siap: false, pesan: PESAN_SQL_0186, guru: { nama: guru.name }, tugas: [] }
  if (error) throw createError({ statusCode: 502, statusMessage: 'Tugas pengujian gagal dimuat.' })

  return {
    siap: true,
    guru: { nama: guru.name },
    tugas: (data || []).map((t: any) => ({
      id: t.id,
      jenjang: t.jenjang,
      set_nama: t.set_nama,
      mode: t.mode,
      jumlah_soal: t.mode === 'semua' ? (Array.isArray(t.soal_ids) && t.soal_ids.length ? t.soal_ids.length : null) : t.jumlah_soal,
      durasi_menit: t.durasi_menit,
      batas_at: t.batas_at,
      catatan_superadmin: t.catatan_superadmin,
      status_tampil: statusPengujian(t),
      sisa_detik: sisaDetikPengujian(t),
      skor: t.status === 'selesai' ? t.skor : null,
      benar: t.status === 'selesai' ? t.benar : null,
      total: t.status === 'selesai' ? t.total : null,
      catatan_guru: t.catatan_guru || ''
    }))
  }
})
