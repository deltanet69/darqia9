import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// PUT /api/admin/spmb/flow/gelombang — simpan jadwal & pengaturan satu gelombang.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const gelombang = Number(b?.gelombang)
  if (![1, 2, 3, 4, 5].includes(gelombang)) throw createError({ statusCode: 400, statusMessage: 'Nomor gelombang tidak valid.' })

  const durasi = Math.min(600, Math.max(5, Number(b?.durasi_menit) || 60))
  const kkm = Math.min(100, Math.max(0, Number(b?.kkm) || 70))
  const uuidAtauNull = (v: unknown) => (typeof v === 'string' && v ? v : null)
  const tanggalAtauNull = (v: unknown) => (typeof v === 'string' && v ? v : null)

  const admin = await serverSupabaseServiceRole(event)
  const { data, error } = await admin.from('spmb_gelombang').update({
    label: typeof b?.label === 'string' && b.label.trim() ? b.label.trim() : `Gelombang ${gelombang}`,
    tes_at: tanggalAtauNull(b?.tes_at),
    durasi_menit: durasi,
    kkm,
    wawancara_tgl: tanggalAtauNull(b?.wawancara_tgl),
    set_smp_id: uuidAtauNull(b?.set_smp_id),
    set_smk_id: uuidAtauNull(b?.set_smk_id),
    publikasi: b?.publikasi === true,
    updated_at: new Date().toISOString()
  }).eq('gelombang', gelombang).select('*').single()
  if (error) throw createError({ statusCode: 502, statusMessage: 'Pengaturan gelombang gagal disimpan: ' + error.message })
  return { ok: true, gelombang: data }
})
