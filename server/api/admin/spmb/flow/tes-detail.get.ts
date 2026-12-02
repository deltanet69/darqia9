import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// GET /api/admin/spmb/flow/tes-detail?id=<no-pendaftaran> — rincian tiap soal & jawaban satu calon siswa.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const id = String(getQuery(event).id || '').trim()
  if (!id || id.length > 40) throw createError({ statusCode: 400, statusMessage: 'Nomor pendaftaran tidak valid.' })
  const admin = await serverSupabaseServiceRole(event)
  const { data } = await admin.from('spmb_tes').select('skor, benar, total, jawaban, soal, submitted_at').eq('reg_id', id).maybeSingle()
  if (!data) throw createError({ statusCode: 404, statusMessage: 'Calon siswa ini belum mengerjakan tes.' })
  // Tes lama (sebelum migrasi 0122) tidak punya salinan soal; rincian diambil dari bank yang sekarang.
  let soal = (data.soal || []) as Array<{ id: string, pertanyaan: string, opsi: string[], kunci: number }>
  const jawaban = (data.jawaban && !Array.isArray(data.jawaban) ? data.jawaban : {}) as Record<string, number>
  if (!soal.length) {
    const ids = Object.keys(jawaban)
    if (ids.length) soal = ((await admin.from('spmb_soal').select('id, pertanyaan, opsi, kunci').in('id', ids)).data || []) as typeof soal
  }
  return {
    skor: data.skor, benar: data.benar, total: data.total, submitted_at: data.submitted_at,
    butir: soal.map((q, i) => ({ no: i + 1, pertanyaan: q.pertanyaan, opsi: q.opsi, kunci: q.kunci, jawab: typeof jawaban[q.id] === 'number' ? jawaban[q.id] : null }))
  }
})
