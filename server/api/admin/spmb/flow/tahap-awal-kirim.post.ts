import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { kirimWaTahapAwal } from '../../../../utils/spmbTahapAwal'

// POST /api/admin/spmb/flow/tahap-awal-kirim { regIds, jenis: 'tagihan' | 'pengingat' }
// Kirim manual WA tagihan/pengingat Pembayaran Tahap Awal ke calon terpilih
// (mis. filter "Lulus, Belum Lunas Tahap Awal" di tab Kirim WA).
// Tagihan anti-dobel permanen per calon; pengingat anti-dobel per hari.
// Template lunas TIDAK lewat sini: kata sandi portal dibuat per orang tua di
// Langkah 5 (akses-ortu), hanya setelah Tahap 1 lunas.
export default defineEventHandler(async (event) => {
  const claims = await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  const jenis = b?.jenis === 'pengingat' ? 'pengingat' : b?.jenis === 'tagihan' ? 'tagihan' : null
  if (!jenis) throw createError({ statusCode: 400, statusMessage: 'Jenis kiriman tidak valid.' })
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu penerima.' })
  if (regIds.length > 500) throw createError({ statusCode: 400, statusMessage: 'Maksimal 500 penerima sekali kirim.' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: regs } = await admin.from('spmb_registrations')
    .select('id, jenjang, jurusan, s_nama, o_nama, o_hp, status, gelombang, keputusan_tes, student_id, ditempatkan_at')
    .in('id', regIds)
  const ditemukan = new Set((regs || []).map((r: any) => r.id))
  const hasil = await kirimWaTahapAwal(admin, (regs || []) as any[], jenis, {
    sumber: 'admin',
    dikirimOleh: claims?.email || claims?.user_metadata?.name || null
  })
  return { ok: true, ...hasil, tidakDitemukan: regIds.filter(id => !ditemukan.has(id)).length }
})
