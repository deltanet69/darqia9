import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

// PUT /api/admin/spmb/flow/gelombang — simpan jadwal & pengaturan satu gelombang (buat baru bila belum ada).
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const gelombang = Number(b?.gelombang)
  if (!Number.isInteger(gelombang) || gelombang < 1 || gelombang > 20) throw createError({ statusCode: 400, statusMessage: 'Nomor gelombang tidak valid.' })

  const durasi = Math.min(600, Math.max(5, Number(b?.durasi_menit) || 60))
  // KKM 0 sah; hanya nilai kosong / bukan angka yang jatuh ke 70.
  const kkmMasuk = typeof b?.kkm === 'number' || (typeof b?.kkm === 'string' && b.kkm.trim() !== '') ? Number(b.kkm) : NaN
  const kkm = Number.isFinite(kkmMasuk) ? Math.min(100, Math.max(0, kkmMasuk)) : 70
  const uuidAtauNull = (v: unknown) => (typeof v === 'string' && v ? v : null)
  const tanggalAtauNull = (v: unknown) => (typeof v === 'string' && v ? v : null)

  const admin = await serverSupabaseServiceRole(event)
  const { data, error } = await admin.from('spmb_gelombang').upsert({
    gelombang,
    label: typeof b?.label === 'string' && b.label.trim() ? b.label.trim() : `Gelombang ${gelombang}`,
    tes_at: tanggalAtauNull(b?.tes_at),
    ruang_tes: typeof b?.ruang_tes === 'string' && b.ruang_tes.trim() ? b.ruang_tes.trim().slice(0, 60) : null,
    durasi_menit: durasi,
    kkm,
    wawancara_tgl: tanggalAtauNull(b?.wawancara_tgl),
    set_smp_id: uuidAtauNull(b?.set_smp_id),
    set_smk_id: uuidAtauNull(b?.set_smk_id),
    publikasi: b?.publikasi === true,
    // Hanya ditimpa bila dikirim, jadi tayangkan/tambah gelombang tidak mereset pengaturan tes.
    ...(typeof b?.acak_soal === 'boolean' && { acak_soal: b.acak_soal }),
    ...(b?.jumlah_soal !== undefined && { jumlah_soal: Math.min(100, Math.max(1, Math.round(Number(b.jumlah_soal)) || 40)) }),
    updated_at: new Date().toISOString()
  }, { onConflict: 'gelombang' }).select('*').single()
  if (error) throw createError({ statusCode: 502, statusMessage: 'Pengaturan gelombang gagal disimpan: ' + error.message })
  return { ok: true, gelombang: data }
})
