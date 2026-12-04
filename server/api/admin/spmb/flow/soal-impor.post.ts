import { serverSupabaseServiceRole } from '#supabase/server'
import { setBankJenjang } from '../../../../utils/spmbFlow'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { mapelSpmb } from '../../../../../app/utils/spmbFlowCore'

// POST /api/admin/spmb/flow/soal-impor { jenjang, mapel, soal: [{ pertanyaan, opsi[4], kunci 0..3, mapel? }] }
// Impor massal dari .docx (dibaca di browser), maksimal 300 soal per berkas. Mapel per soal (kolom MATA_PELAJARAN di Word)
// diutamakan; bila kosong memakai mapel yang dipilih saat impor.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const key = b?.jenjang === 'SMK' ? 'SMK' : 'SMP'
  const daftar = Array.isArray(b?.soal) ? (b.soal as Record<string, unknown>[]) : []
  if (!daftar.length || daftar.length > 300) throw createError({ statusCode: 400, statusMessage: 'Jumlah soal harus 1 sampai 300.' })
  const mapelAwal = mapelSpmb(b?.mapel)

  const baris = daftar.map((q, i) => {
    const pertanyaan = typeof q?.pertanyaan === 'string' ? q.pertanyaan.trim() : ''
    const opsi = Array.isArray(q?.opsi) ? (q.opsi as unknown[]).map(x => String(x ?? '').trim()) : []
    const kunci = Number(q?.kunci)
    const mapel = mapelSpmb(q?.mapel) || mapelAwal
    if (!mapel) throw createError({ statusCode: 400, statusMessage: `Soal ke-${i + 1}: mata pelajaran belum dipilih.` })
    if (!pertanyaan || opsi.length !== 4 || opsi.some(o => !o) || ![0, 1, 2, 3].includes(kunci)) {
      throw createError({ statusCode: 400, statusMessage: `Soal ke-${i + 1} tidak valid.` })
    }
    return { mapel, pertanyaan, opsi, kunci }
  })

  const admin = await serverSupabaseServiceRole(event)
  const setId = await setBankJenjang(admin, key)
  const { count } = await admin.from('spmb_soal').select('id', { count: 'exact', head: true }).eq('set_id', setId)
  const { error } = await admin.from('spmb_soal').insert(baris.map((r, i) => ({ ...r, set_id: setId, urutan: (count || 0) + i + 1 })))
  if (error) throw createError({ statusCode: 502, statusMessage: 'Soal gagal diimpor: ' + error.message })
  return { ok: true, jumlah: baris.length }
})
