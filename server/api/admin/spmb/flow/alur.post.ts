import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { kirimTagihanTahapAwalOtomatis } from '../../../../utils/spmbTahapAwal'

const KEPUTUSAN = ['Belum Diputuskan', 'Lulus', 'Tidak Lulus', 'Cadangan']

// POST /api/admin/spmb/flow/alur — ubah gelombang dan/atau keputusan tes satu pendaftar.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const id = typeof b?.id === 'string' ? b.id : ''
  if (!id) throw createError({ statusCode: 400, statusMessage: 'ID pendaftaran wajib diisi.' })
  const ubah: Record<string, unknown> = {}
  if (b?.gelombang !== undefined) {
    const g = Number(b.gelombang)
    if (!Number.isInteger(g) || g < 1 || g > 20) throw createError({ statusCode: 400, statusMessage: 'Gelombang tidak valid.' })
    ubah.gelombang = g
  }
  if (b?.keputusan_tes !== undefined) {
    if (!KEPUTUSAN.includes(String(b.keputusan_tes))) throw createError({ statusCode: 400, statusMessage: 'Keputusan tidak valid.' })
    ubah.keputusan_tes = String(b.keputusan_tes)
  }
  if (!Object.keys(ubah).length) throw createError({ statusCode: 400, statusMessage: 'Tidak ada perubahan.' })
  const admin = await serverSupabaseServiceRole(event)
  const { data: sebelum } = ubah.keputusan_tes
    ? await admin.from('spmb_registrations').select('keputusan_tes').eq('id', id).maybeSingle()
    : { data: null }
  const { error } = await admin.from('spmb_registrations').update(ubah).eq('id', id)
  if (error) throw createError({ statusCode: 502, statusMessage: 'Perubahan gagal disimpan: ' + error.message })
  // Baru dinyatakan Lulus: tagihan Pembayaran Tahap Awal masuk antrean WA
  // (bila saklar otomatis nyala + setingan lengkap; anti-dobel per calon).
  let tagihanTahapAwal = null
  if (ubah.keputusan_tes === 'Lulus' && sebelum?.keputusan_tes !== 'Lulus') {
    tagihanTahapAwal = await kirimTagihanTahapAwalOtomatis(admin, [id])
  }
  return { ok: true, tagihanTahapAwal }
})
