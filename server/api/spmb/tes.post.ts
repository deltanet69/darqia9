import { serverSupabaseServiceRole } from '#supabase/server'
import { ambilGelombang, jendelaTes, setIdUntuk, jenjangKeyDariJenjang } from '../../utils/spmbFlow'

// POST /api/spmb/tes { id, jawaban: (0..3 | null)[] }
// Kirim jawaban tes: jendela & kunci diperiksa ulang di server, skor
// dihitung di server, hasil tersimpan satu kali per pendaftar.
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' ? b.id.trim() : ''
  const jawaban = Array.isArray(b?.jawaban) ? (b.jawaban as unknown[]) : []
  if (!id || id.length > 40) throw createError({ statusCode: 400, statusMessage: 'Link tes tidak valid.' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: reg } = await admin.from('spmb_registrations')
    .select('id, jenjang, gelombang').eq('id', id).maybeSingle()
  if (!reg) throw createError({ statusCode: 404, statusMessage: 'Data pendaftaran tidak ditemukan.' })

  const { data: sudah } = await admin.from('spmb_tes').select('reg_id').eq('reg_id', id).maybeSingle()
  if (sudah) return { ok: false, keadaan: 'sudah' as const }

  const gel = await ambilGelombang(admin, reg.gelombang || 1)
  const jendela = gel ? jendelaTes(gel) : null
  if (!gel || !jendela) throw createError({ statusCode: 400, statusMessage: 'Jadwal tes belum diatur panitia.' })
  const sekarang = new Date()
  if (sekarang < jendela.buka || sekarang > jendela.tutup) {
    return { ok: false, keadaan: 'di_luar_jendela' as const }
  }
  const setId = setIdUntuk(gel, jenjangKeyDariJenjang(reg.jenjang))
  if (!setId) throw createError({ statusCode: 400, statusMessage: 'Set soal belum diatur panitia.' })
  const { data: soal } = await admin.from('spmb_soal')
    .select('id, kunci').eq('set_id', setId).order('urutan')
  if (!soal?.length) throw createError({ statusCode: 400, statusMessage: 'Soal belum tersedia.' })

  let benar = 0
  soal.forEach((q: any, i: number) => {
    const j = jawaban[i]
    if (typeof j === 'number' && j === q.kunci) benar++
  })
  const skor = Math.round((benar / soal.length) * 100)
  const { error } = await admin.from('spmb_tes').insert({
    reg_id: id,
    set_id: setId,
    skor,
    benar,
    total: soal.length,
    jawaban
  })
  if (error) {
    if ((error as { code?: string }).code === '23505') return { ok: false, keadaan: 'sudah' as const }
    throw createError({ statusCode: 502, statusMessage: 'Jawaban gagal disimpan. Coba lagi.' })
  }
  return { ok: true, keadaan: 'terkirim' as const, skor, benar, total: soal.length }
})
