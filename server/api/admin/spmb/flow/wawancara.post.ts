import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'

const STATUS = ['Belum Dijadwalkan', 'Terjadwal', 'Selesai']

// POST /api/admin/spmb/flow/wawancara — simpan hasil wawancara orang tua satu pendaftar.
export default defineEventHandler(async (event) => {
  await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regId = typeof b?.reg_id === 'string' ? b.reg_id : ''
  if (!regId) throw createError({ statusCode: 400, statusMessage: 'ID pendaftaran wajib diisi.' })
  const status = String(b?.status || 'Terjadwal')
  if (!STATUS.includes(status)) throw createError({ statusCode: 400, statusMessage: 'Status wawancara tidak valid.' })
  const bacaSkor = (v: unknown, nama: string) => {
    if (v === null || v === undefined || v === '') return null
    const n = Number(v)
    if (!Number.isFinite(n) || n < 0 || n > 100) throw createError({ statusCode: 400, statusMessage: `Skor ${nama} harus 0–100.` })
    return n
  }
  const skor = bacaSkor(b?.skor, 'wawancara orang tua')
  const skorQuran = bacaSkor(b?.skor_quran, 'baca Qur\'an')
  const skorSiswa = bacaSkor(b?.skor_siswa, 'wawancara siswa')
  if (status === 'Selesai' && (skor === null || skorQuran === null || skorSiswa === null)) {
    throw createError({ statusCode: 400, statusMessage: 'Wawancara yang selesai wajib memiliki ketiga skor.' })
  }
  const admin = await serverSupabaseServiceRole(event)
  const { data, error } = await admin.from('spmb_wawancara').upsert({
    reg_id: regId,
    status,
    skor,
    skor_quran: skorQuran,
    skor_siswa: skorSiswa,
    catatan: typeof b?.catatan === 'string' ? b.catatan : null,
    updated_at: new Date().toISOString()
  }, { onConflict: 'reg_id' }).select('*').single()
  if (error) throw createError({ statusCode: 502, statusMessage: 'Wawancara gagal disimpan: ' + error.message })
  return { ok: true, wawancara: data }
})
