import { gerbangSuperadminPengujian, konfigurasiTesCalon, PESAN_SQL_0186, tabelPengujianAda } from '../../../../utils/spmbPengujian'
import { statusPengujian } from '../../../../../app/utils/spmbPengujianCore'

// GET /api/admin/spmb/pengujian — panel Superadmin: set bank soal per jenjang,
// daftar guru, assignment pengujian + progres. Tabel belum ada (SQL 0186
// belum dijalankan) -> siap:false dengan petunjuk, bukan error.
export default defineEventHandler(async (event) => {
  const { supabase } = await gerbangSuperadminPengujian(event)
  setResponseHeader(event, 'Cache-Control', 'private, no-store')

  const cek = await supabase.from('spmb_pengujian_assignment').select('id').limit(1)
  if (!tabelPengujianAda(cek.error)) return { siap: false, pesan: PESAN_SQL_0186 }

  const [sets, soal, guru, tugas, konfig] = await Promise.all([
    supabase.from('spmb_set_soal').select('id, nama, jenjang').order('created_at'),
    supabase.from('spmb_soal').select('id, set_id'),
    supabase.from('teachers').select('id, name, grade, phone, user_id, active').order('name'),
    supabase.from('spmb_pengujian_assignment').select('*').order('created_at', { ascending: false }),
    konfigurasiTesCalon(supabase)
  ])

  const jumlahPerSet = new Map<string, number>()
  for (const q of soal.data || []) jumlahPerSet.set(q.set_id, (jumlahPerSet.get(q.set_id) || 0) + 1)
  const bankJenjang = (['SMP', 'SMK'] as const).map((jenjang) => {
    const setJenjang = (sets.data || []).filter((s: any) => s.jenjang === jenjang)
    const list = (tugas.data || []).filter((t: any) => t.jenjang === jenjang)
    const selesai = list.filter((t: any) => statusPengujian(t) === 'selesai')
    return {
      jenjang,
      nama: setJenjang[0]?.nama || `Bank Soal SPMB ${jenjang}`,
      set_id: setJenjang[0]?.id || null,
      jumlah_soal_bank: setJenjang.reduce((n: number, s: any) => n + (jumlahPerSet.get(s.id) || 0), 0),
      ditugaskan: list.length,
      selesai: selesai.length,
      rata_skor: selesai.length ? Math.round(selesai.reduce((n: number, t: any) => n + (t.skor || 0), 0) / selesai.length) : null
    }
  })

  return {
    siap: true,
    bank: bankJenjang,
    konfigurasi: konfig,
    guru: (guru.data || [])
      .filter((g: any) => g.active !== false)
      .map((g: any) => ({ id: g.id, nama: g.name, grade: g.grade || '', punya_akun: !!g.user_id, punya_wa: !!String(g.phone || '').trim() })),
    assignment: (tugas.data || []).map((t: any) => ({ ...t, status_tampil: statusPengujian(t), jumlah_tanda: Array.isArray(t.tanda) ? t.tanda.length : 0 }))
  }
})
