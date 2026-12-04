import { serverSupabaseServiceRole } from '#supabase/server'
import { setBankJenjang } from '../../../../utils/spmbFlow'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { mapelSpmb } from '../../../../../app/utils/spmbFlowCore'

// POST /api/admin/spmb/flow/soal — tambah satu soal ke Bank Soal SPMB.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const key = b?.jenjang === 'SMK' ? 'SMK' : 'SMP'
  const pertanyaan = typeof b?.pertanyaan === 'string' ? b.pertanyaan.trim() : ''
  const opsi = Array.isArray(b?.opsi) ? (b.opsi as unknown[]).map(x => String(x ?? '').trim()) : []
  const kunci = Number(b?.kunci)
  const mapel = mapelSpmb(b?.mapel)
  if (!mapel) throw createError({ statusCode: 400, statusMessage: 'Pilih mata pelajaran soal.' })
  if (!pertanyaan) throw createError({ statusCode: 400, statusMessage: 'Pertanyaan wajib diisi.' })
  if (opsi.length !== 4 || opsi.some(o => !o)) throw createError({ statusCode: 400, statusMessage: 'Keempat pilihan jawaban wajib diisi.' })
  if (![0, 1, 2, 3].includes(kunci)) throw createError({ statusCode: 400, statusMessage: 'Kunci jawaban tidak valid.' })

  const admin = await serverSupabaseServiceRole(event)
  const setId = await setBankJenjang(admin, key)
  const { count } = await admin.from('spmb_soal').select('id', { count: 'exact', head: true }).eq('set_id', setId)
  const { data, error } = await admin.from('spmb_soal')
    .insert({ set_id: setId, mapel, pertanyaan, opsi, kunci, urutan: (count || 0) + 1 })
    .select('*').single()
  if (error) throw createError({ statusCode: 502, statusMessage: 'Soal gagal disimpan: ' + error.message })
  return { ok: true, soal: data }
})
