import { serverSupabaseServiceRole } from '#supabase/server'
import { ambilGelombang, jendelaTes, setIdUntuk, jenjangKeyDariJenjang, fmtJadwalTes } from '../../utils/spmbFlow'

// GET /api/spmb/tes?id=<no-pendaftaran>
// Gerbang halaman tes publik: jendela dibuka 10 menit sebelum jadwal dan
// ditutup saat durasi habis (diperiksa di server). Soal dikirim TANPA kunci
// jawaban; penilaian selalu di server (tes.post).
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const id = String(getQuery(event).id || '').trim()
  if (!id || id.length > 40) throw createError({ statusCode: 400, statusMessage: 'Link tes tidak valid.' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: reg } = await admin.from('spmb_registrations')
    .select('id, s_nama, jenjang, gelombang').eq('id', id).maybeSingle()
  if (!reg) throw createError({ statusCode: 404, statusMessage: 'Data pendaftaran tidak ditemukan.' })

  const dasar = { id: reg.id, nama: reg.s_nama, jenjang: jenjangKeyDariJenjang(reg.jenjang) }
  const { data: sudah } = await admin.from('spmb_tes').select('reg_id').eq('reg_id', id).maybeSingle()
  if (sudah) return { ...dasar, keadaan: 'sudah' as const }

  const gel = await ambilGelombang(admin, reg.gelombang || 1)
  if (!gel) return { ...dasar, keadaan: 'belum_diatur' as const }
  const jendela = jendelaTes(gel)
  if (!jendela) return { ...dasar, keadaan: 'belum_diatur' as const }

  const sekarang = new Date()
  if (sekarang < jendela.buka) {
    return { ...dasar, keadaan: 'belum_dibuka' as const, buka: jendela.buka.toISOString(), jadwal: fmtJadwalTes(gel.tes_at) }
  }
  if (sekarang > jendela.tutup) {
    return { ...dasar, keadaan: 'berakhir' as const, jadwal: fmtJadwalTes(gel.tes_at) }
  }
  const setId = setIdUntuk(gel, dasar.jenjang)
  if (!setId) return { ...dasar, keadaan: 'belum_diatur' as const }
  const { data: set } = await admin.from('spmb_set_soal').select('nama').eq('id', setId).maybeSingle()
  const { data: soal } = await admin.from('spmb_soal')
    .select('id, pertanyaan, opsi').eq('set_id', setId).order('urutan')
  if (!set || !soal?.length) return { ...dasar, keadaan: 'belum_diatur' as const }

  return {
    ...dasar,
    keadaan: 'bisa' as const,
    setNama: set.nama,
    soal,
    sisaDetik: Math.max(0, Math.floor((jendela.tutup.getTime() - sekarang.getTime()) / 1000)),
    jadwal: fmtJadwalTes(gel.tes_at)
  }
})
