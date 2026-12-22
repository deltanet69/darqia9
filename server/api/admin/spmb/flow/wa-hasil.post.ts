import { serverSupabaseServiceRole } from '#supabase/server'
import { wajibStaf } from '../../../../utils/wajibStaf'
import { antrikanWaFlow, renderTemplateFlow, type BarisGelombang, type BarisRegFlow } from '../../../../utils/spmbFlow'
import { konteksTahapAwal, variabelTahapAwal } from '../../../../utils/spmbTahapAwal'

// POST /api/admin/spmb/flow/wa-hasil
// Kabari orang tua hasil tes (Lulus / Tidak Lulus) memakai template sistem
// hasil_lulus / hasil_tidak yang bisa diubah admin. Satu pendaftar hanya
// menerima kabar yang sama satu kali (dedupe per keputusan).
export default defineEventHandler(async (event) => {
  const claims = await wajibStaf(event)
  const b = await readBody(event).catch(() => null) as Record<string, unknown> | null
  const regIds = Array.isArray(b?.regIds) ? (b.regIds as unknown[]).filter(x => typeof x === 'string') as string[] : []
  if (!regIds.length) throw createError({ statusCode: 400, statusMessage: 'Pilih minimal satu penerima.' })
  if (regIds.length > 500) throw createError({ statusCode: 400, statusMessage: 'Maksimal 500 penerima sekali kirim.' })

  const admin = await serverSupabaseServiceRole(event)
  const { data: tpls } = await admin.from('spmb_wa_templates').select('*').in('kunci', ['hasil_lulus', 'hasil_tidak'])
  const tplLulus = (tpls || []).find((t: any) => t.kunci === 'hasil_lulus')
  const tplTidak = (tpls || []).find((t: any) => t.kunci === 'hasil_tidak')
  if (!tplLulus || !tplTidak) throw createError({ statusCode: 404, statusMessage: 'Template hasil belum ada. Jalankan migrasi 0110 terlebih dahulu.' })

  const { data: regs } = await admin.from('spmb_registrations')
    .select('id, jenjang, jurusan, s_nama, o_nama, o_hp, status, gelombang, keputusan_tes, student_id, ditempatkan_at')
    .in('id', regIds)
  const { data: gels } = await admin.from('spmb_gelombang').select('*')
  const gelMap = new Map<number, BarisGelombang>((gels || []).map((g: any) => [g.gelombang, g]))
  const { data: tesRows } = await admin.from('spmb_tes').select('reg_id, skor').in('reg_id', regIds)
  const skorMap = new Map<string, number>((tesRows || []).map((t: any) => [t.reg_id, t.skor]))

  const konteks = await konteksTahapAwal(admin, (regs || []) as any[])
  const batchId = `hasil-${Date.now().toString(36)}`
  const hasil = { diantrikan: 0, sudahAntre: 0, tanpaNomor: 0, gagal: 0, belumDiputuskan: 0, tidakDitemukan: 0 }
  for (const id of regIds) {
    const r = (regs || []).find((x: any) => x.id === id) as BarisRegFlow | undefined
    if (!r) { hasil.tidakDitemukan++; continue }
    const tpl = r.keputusan_tes === 'Lulus' ? tplLulus : r.keputusan_tes === 'Tidak Lulus' ? tplTidak : null
    if (!tpl) { hasil.belumDiputuskan++; continue }
    const label = r.keputusan_tes === 'Lulus' ? 'Hasil Tes — Lulus' : 'Hasil Tes — Tidak Lulus'
    const isi = renderTemplateFlow((tpl as any).isi, r, gelMap.get(r.gelombang || 1) || null, { skor: skorMap.get(r.id) ?? null, variabel: variabelTahapAwal(konteks[r.id]) })
    const keadaan = await antrikanWaFlow(admin, r, label, isi, `${r.id}:hasil:${r.keputusan_tes}`, null, {
      fungsi: 'hasil', templateKunci: r.keputusan_tes === 'Lulus' ? 'hasil_lulus' : 'hasil_tidak',
      sumber: 'admin', batchId, dikirimOleh: claims?.email || claims?.user_metadata?.name || null
    })
    if (keadaan === 'antre') hasil.diantrikan++
    else if (keadaan === 'sudah_antre') hasil.sudahAntre++
    else if (keadaan === 'tanpa_nomor') hasil.tanpaNomor++
    else hasil.gagal++
  }
  return { ok: true, ...hasil }
})
