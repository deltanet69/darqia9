import { versiSoal } from '../../utils/cbtSiswa'
import { bukaUji, galat, galatDb, penugasanUji, petaBankUji, sesiAktifUji, sisaDetikUji, tabelSoal } from '../../utils/cbtUji'

// Bentuk balikan sama dengan /api/cbt/siapkan agar useCbtExam tak perlu cabang khusus.
export default defineEventHandler(async (event) => {
  const ctx = await bukaUji(event)
  const p = await penugasanUji(ctx)
  const s = await sesiAktifUji(ctx, p.id)
  if (!s) throw galat(404, 'Atur pengujian terlebih dahulu.')
  const bank = (await petaBankUji(ctx.db, [p])).get(p.id)
  if (!bank) throw galat(404, 'Bank soal tidak ditemukan.')

  const { data, error } = await ctx.db.from(tabelSoal(p.source)).select('*').in('id', s.soal_ids)
  galatDb(error)
  const peta = new Map((data || []).map((q: any) => [q.id, q]))
  // Kunci dan rubrik tidak boleh sampai ke peramban; isian_pasti menandai esai berjawaban pasti (sama seperti cbt_soal_ujian).
  const questions = s.soal_ids.filter(id => peta.has(id)).map((id) => {
    const { answer_key, rubric, rubric_score, created_at, jawaban_pasti, ...q } = peta.get(id) as any
    return { ...q, isian_pasti: String(jawaban_pasti ?? '').trim() !== '' }
  })
  if (!questions.length) throw galat(403, 'Soal bank ini sudah tidak tersedia.')

  const { data: profil } = await ctx.db.from('profiles').select('name').eq('id', ctx.uid).maybeSingle()
  const info = {
    serverNow: new Date().toISOString(), id: p.id, source: 'uji', name: bank.name || bank.code, code: bank.code,
    duration: s.durasi, studentName: String(profil?.name || ctx.email), classroom: bank.classroom, subject: bank.subject,
    jenis: 'uji', mulaiPada: s.mulai_pada, sisaDetik: sisaDetikUji(s), pelanggaran: s.pelanggaran,
    terkunci: s.pelanggaran >= 3, jawaban: s.jawaban || {},
    acak: { pg: s.acak, singkat: s.acak, esai: s.acak }, versiSoal: versiSoal(questions)
  }
  if (ctx.body.tanpaSoal === true && ctx.body.versi === info.versiSoal) return info
  return { ...info, questions }
})
